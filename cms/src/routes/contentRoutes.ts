import {Router} from 'express';
import {z} from 'zod';
import type {AppConfig} from '../config.js';
import type {DbClient} from '../db/database.js';
import {
  createAuthRateLimiter,
  hasContentPermission,
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {validateMdxContent} from '../services/mdxValidator.js';
import {
  removePostFromDocusaurus,
  syncCategoryJson,
  syncPostToDocusaurus,
  type PostSyncRecord,
} from '../services/docusaurusSync.js';
import {recordAudit} from '../services/audit.js';
import type {AppriseNotifier} from '../services/notifier.js';

const contentTypeSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(80),
  directory: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-zA-Z0-9/_-]*$/),
  description: z.string().max(300).default(''),
  default_view: z.enum(['table', 'grid', 'kanban']).default('table'),
  schema_json: z.string().default('[]'),
  searchable_fields_json: z.string().default('["title","excerpt","body_mdx"]'),
});

const postCreateSchema = z.object({
  content_type_id: z.number().int().positive(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9/_-]+$/i),
  title: z.string().trim().min(1).max(200),
  excerpt: z.string().max(500).default(''),
  body_mdx: z.string().default(''),
  frontmatter_json: z.string().default('{}'),
  status: z
    .enum(['draft', 'pending_approval', 'scheduled', 'published'])
    .default('draft'),
  comments_enabled: z.boolean().default(true),
  locale: z.string().trim().min(2).max(16).default('en'),
});

const postUpdateSchema = postCreateSchema.partial();

const reviewSchema = z.object({
  decision: z.enum(['approve_publish', 'approve_include', 'reject']),
  review_notes: z.string().max(1000).default(''),
});

function sanitizeFtsQuery(input: string): string {
  const tokens = input
    .trim()
    .replace(/["'*^(){}[\]:]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export function createContentRoutes(
  db: DbClient,
  config: AppConfig,
  onDocsChanged?: () => void,
  notifier?: AppriseNotifier,
): Router {
  const router = Router();

  function saveRevision(
    postId: number,
    data: {
      title: string;
      excerpt: string;
      body_mdx: string;
      frontmatter_json: string;
      status: string;
    },
    editedBy: number | null,
    summary: string,
  ): void {
    db.prepare(
      `
      INSERT INTO post_revisions (post_id, title, excerpt, body_mdx, frontmatter_json, status, edited_by, edit_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      postId,
      data.title,
      data.excerpt,
      data.body_mdx,
      data.frontmatter_json,
      data.status,
      editedBy,
      summary,
    );
  }

  // --- Content Types (Configurable) ---
  router.get('/content-types', (_req, res) => {
    const types = db
      .prepare(
        `
        SELECT ct.*,
          (SELECT COUNT(*) FROM posts p WHERE p.content_type_id = ct.id) as post_count
        FROM content_types ct
        ORDER BY ct.position ASC, ct.id ASC
      `,
      )
      .all();
    res.json({contentTypes: types});
  });

  // Drag-and-drop reorder Content Types & sync _category_.json positions
  router.post(
    '/content-types/reorder',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      if (ids.length === 0) {
        res.status(400).json({error: 'Provide an ordered list of content type IDs.'});
        return;
      }

      const updatePos = db.prepare(
        "UPDATE content_types SET position = ?, updated_at = datetime('now') WHERE id = ?",
      );
      const getCt = db.prepare(
        'SELECT id, name, directory, description FROM content_types WHERE id = ?',
      );

      let pos = 2;
      for (const id of ids) {
        updatePos.run(pos, id);
        const ct = getCt.get(id) as
          | {id: number; name: string; directory: string; description: string}
          | undefined;
        if (ct?.directory) {
          syncCategoryJson(config.docsDir, ct.directory, ct.name, pos, ct.description);
        }
        pos += 1;
      }

      recordAudit(
        db,
        req.user,
        'content_type.reorder',
        'content_type',
        ids.join(','),
        `Reordered ${ids.length} sidebar categories`,
      );
      onDocsChanged?.();
      res.json({ok: true});
    },
  );

  // Drag-and-drop reorder Posts within a category & update frontmatter sidebar_position
  router.post(
    '/posts/reorder',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      if (ids.length === 0) {
        res.status(400).json({error: 'Provide an ordered list of post IDs.'});
        return;
      }

      const getPost = db.prepare(`
        SELECT p.*, ct.directory
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.id = ?
      `);
      const updateFm = db.prepare(
        "UPDATE posts SET frontmatter_json = ?, updated_at = datetime('now') WHERE id = ?",
      );

      let position = 1;
      for (const id of ids) {
        const post = getPost.get(id) as unknown as PostSyncRecord | undefined;
        if (!post) continue;
        let fm: Record<string, unknown> = {};
        try {
          fm = JSON.parse(post.frontmatter_json || '{}') as Record<string, unknown>;
        } catch {
          fm = {};
        }
        fm.sidebar_position = position;
        const nextFm = JSON.stringify(fm);
        updateFm.run(nextFm, id);
        if (post.status === 'published') {
          post.frontmatter_json = nextFm;
          syncPostToDocusaurus(config.docsDir, post);
        }
        position += 1;
      }

      recordAudit(
        db,
        req.user,
        'post.reorder',
        'post',
        ids.join(','),
        `Reordered ${ids.length} posts in sidebar`,
      );
      onDocsChanged?.();
      res.json({ok: true});
    },
  );

  router.post(
    '/content-types',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const parsed = contentTypeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid content type.'});
        return;
      }
      const d = parsed.data;
      try {
        const info = db
          .prepare(
            `
            INSERT INTO content_types
              (slug, name, directory, description, default_view, schema_json, searchable_fields_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `,
          )
          .run(
            d.slug,
            d.name,
            d.directory,
            d.description,
            d.default_view,
            d.schema_json,
            d.searchable_fields_json,
          );
        const newId = Number(info.lastInsertRowid);
        const insertPerm = db.prepare(`
          INSERT OR IGNORE INTO permissions
            (role, content_type_id, can_create, can_read, can_update, can_delete, can_publish, can_moderate)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        insertPerm.run('admin', newId, 1, 1, 1, 1, 1, 1);
        insertPerm.run('moderator', newId, 1, 1, 1, 1, 1, 1);
        insertPerm.run('contributor', newId, 1, 1, 1, 0, 0, 0);

        if (d.directory) {
          syncCategoryJson(config.docsDir, d.directory, d.name, newId + 1, d.description);
          onDocsChanged?.();
        }

        const created = db
          .prepare('SELECT * FROM content_types WHERE id = ?')
          .get(newId);
        res.status(201).json({contentType: created});
      } catch {
        res.status(409).json({error: 'Content type slug already exists.'});
      }
    },
  );

  router.put(
    '/content-types/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const id = Number(req.params.id);
      const parsed = contentTypeSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid update payload.'});
        return;
      }
      const existing = db
        .prepare('SELECT * FROM content_types WHERE id = ?')
        .get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({error: 'Content type not found.'});
        return;
      }
      const merged = {...existing, ...parsed.data};
      db.prepare(
        `
        UPDATE content_types
        SET slug = ?, name = ?, directory = ?, description = ?, default_view = ?,
            schema_json = ?, searchable_fields_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `,
      ).run(
        merged.slug as string,
        merged.name as string,
        merged.directory as string,
        merged.description as string,
        merged.default_view as string,
        merged.schema_json as string,
        merged.searchable_fields_json as string,
        id,
      );
      if (merged.directory) {
        syncCategoryJson(
          config.docsDir,
          merged.directory as string,
          merged.name as string,
          id + 1,
          (merged.description as string) || '',
        );
        onDocsChanged?.();
      }
      const updated = db
        .prepare('SELECT * FROM content_types WHERE id = ?')
        .get(id);
      res.json({contentType: updated});
    },
  );

  router.delete(
    '/content-types/:id',
    requireRoles('admin'),
    (req, res) => {
      const id = Number(req.params.id);
      const result = db.prepare('DELETE FROM content_types WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({error: 'Content type not found.'});
        return;
      }
      res.json({ok: true});
    },
  );

  // --- Posts CRUD + Contributor Approval Workflow ---
  router.get('/posts', (req: AuthedRequest, res) => {
    const contentTypeId = req.query.content_type_id
      ? Number(req.query.content_type_id)
      : null;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    const authorId = req.query.author_id ? Number(req.query.author_id) : null;
    const commentsEnabled =
      req.query.comments_enabled === 'true'
        ? 1
        : req.query.comments_enabled === 'false'
          ? 0
          : null;

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    // Public/unauthenticated readers only see published posts
    if (!req.user) {
      conditions.push("p.status = 'published'");
    } else if (status) {
      conditions.push('p.status = ?');
      params.push(status);
    }

    if (contentTypeId) {
      conditions.push('p.content_type_id = ?');
      params.push(contentTypeId);
    }
    if (authorId) {
      conditions.push('p.author_id = ?');
      params.push(authorId);
    }
    if (commentsEnabled !== null) {
      conditions.push('p.comments_enabled = ?');
      params.push(commentsEnabled);
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const posts = db
      .prepare(
        `
        SELECT p.*,
          ct.name as content_type_name,
          ct.slug as content_type_slug,
          ct.directory as content_type_directory,
          u.username as author_username,
          r.username as reviewer_username,
          (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'approved') as comment_count
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        LEFT JOIN users u ON u.id = p.author_id
        LEFT JOIN users r ON r.id = p.reviewer_id
        ${whereSql}
        ORDER BY p.updated_at DESC
      `,
      )
      .all(...params);

    res.json({posts});
  });

  router.get('/posts/by-slug/*', (req: AuthedRequest, res) => {
    const slug = (req.params as Record<string, string>)[0] || '';
    const post = db
      .prepare(
        `
        SELECT p.*, ct.name as content_type_name, ct.slug as content_type_slug
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.slug = ?
      `,
      )
      .get(slug) as Record<string, unknown> | undefined;

    if (!post || (!req.user && post.status !== 'published')) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    res.json({post});
  });

  router.get('/posts/:id', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const post = db
      .prepare(
        `
        SELECT p.*,
          ct.name as content_type_name,
          ct.slug as content_type_slug,
          ct.directory as content_type_directory,
          u.username as author_username,
          r.username as reviewer_username
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        LEFT JOIN users u ON u.id = p.author_id
        LEFT JOIN users r ON r.id = p.reviewer_id
        WHERE p.id = ?
      `,
      )
      .get(id) as Record<string, unknown> | undefined;

    if (!post || (!req.user && post.status !== 'published')) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    res.json({post});
  });

  router.post('/posts', requireAuth, (req: AuthedRequest, res) => {
    const parsed = postCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid post payload.'});
      return;
    }
    const d = parsed.data;
    const user = req.user!;

    if (!hasContentPermission(db, user.role, d.content_type_id, 'can_create')) {
      res.status(403).json({error: 'You do not have permission to create in this content type.'});
      return;
    }

    const ct = db
      .prepare('SELECT id, directory FROM content_types WHERE id = ?')
      .get(d.content_type_id) as {id: number; directory: string} | undefined;
    if (!ct) {
      res.status(404).json({error: 'Content type not found.'});
      return;
    }

    // Contributors cannot publish directly: route to pending_approval unless explicitly draft
    const canPublish = hasContentPermission(
      db,
      user.role,
      d.content_type_id,
      'can_publish',
    );
    let finalStatus = d.status;
    if (user.role === 'contributor' || !canPublish) {
      finalStatus = d.status === 'draft' ? 'draft' : 'pending_approval';
    }

    const publishedAt =
      finalStatus === 'published' ? new Date().toISOString() : null;

    try {
      const info = db
        .prepare(
          `
          INSERT INTO posts (
            content_type_id, slug, title, excerpt, body_mdx, frontmatter_json,
            status, author_id, comments_enabled, locale, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        )
        .run(
          d.content_type_id,
          d.slug,
          d.title,
          d.excerpt,
          d.body_mdx,
          d.frontmatter_json,
          finalStatus,
          user.id,
          d.comments_enabled ? 1 : 0,
          d.locale || 'en',
          publishedAt,
        );

      const postId = Number(info.lastInsertRowid);
      const record = db
        .prepare(
          `
          SELECT p.*, ct.directory
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          WHERE p.id = ?
        `,
        )
        .get(postId) as unknown as PostSyncRecord;

      if (finalStatus === 'published') {
        const syncedPath = syncPostToDocusaurus(config.docsDir, record);
        db.prepare('UPDATE posts SET file_path = ? WHERE id = ?').run(
          syncedPath,
          postId,
        );
        onDocsChanged?.();
      }

      saveRevision(
        postId,
        {
          title: d.title,
          excerpt: d.excerpt,
          body_mdx: d.body_mdx,
          frontmatter_json: d.frontmatter_json,
          status: finalStatus,
        },
        user.id,
        'Initial version',
      );

      if (finalStatus === 'pending_approval') {
        notifier?.notifyAsync(
          'submission',
          'New Post Pending Approval',
          `${user.username} submitted "${d.title}" (/${d.slug}) for review.`,
          'info',
        );
      }

      recordAudit(
        db,
        user,
        'post.create',
        'post',
        postId,
        `Created "${d.title}" (${finalStatus})`,
      );

      const created = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
      res.status(201).json({
        post: created,
        notice:
          user.role === 'contributor' && finalStatus === 'pending_approval'
            ? 'Submitted for Moderator/Admin approval.'
            : undefined,
      });
    } catch {
      res.status(409).json({error: 'A post with that slug already exists.'});
    }
  });

  router.put('/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const parsed = postUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid post update.'});
      return;
    }

    const existing = db
      .prepare(
        `
        SELECT p.*, ct.directory
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.id = ?
      `,
      )
      .get(id) as (PostSyncRecord & {author_id: number | null; content_type_id: number}) | undefined;

    if (!existing) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    const user = req.user!;
    if (!hasContentPermission(db, user.role, existing.content_type_id, 'can_update')) {
      res.status(403).json({error: 'No update permission for this content type.'});
      return;
    }

    const d = parsed.data;
    const nextTypeId = d.content_type_id ?? existing.content_type_id;
    const canPublish = hasContentPermission(db, user.role, nextTypeId, 'can_publish');

    // Contributors can edit any post, but changes always go to pending_approval (or draft) for Admin/Mod review
    let nextStatus = d.status ?? existing.status;
    if (user.role === 'contributor' || !canPublish) {
      nextStatus = d.status === 'draft' ? 'draft' : 'pending_approval';
    }

    const nextCommentsEnabled =
      d.comments_enabled !== undefined
        ? d.comments_enabled
          ? 1
          : 0
        : existing.comments_enabled;

    const publishedAt =
      nextStatus === 'published' ? new Date().toISOString() : null;

    db.prepare(
      `
      UPDATE posts
      SET content_type_id = ?, slug = ?, title = ?, excerpt = ?, body_mdx = ?,
          frontmatter_json = ?, status = ?, comments_enabled = ?,
          published_at = COALESCE(?, published_at), updated_at = datetime('now')
      WHERE id = ?
    `,
    ).run(
      nextTypeId,
      d.slug ?? existing.slug,
      d.title ?? existing.title,
      d.excerpt ?? existing.excerpt,
      d.body_mdx ?? existing.body_mdx,
      d.frontmatter_json ?? existing.frontmatter_json,
      nextStatus,
      nextCommentsEnabled,
      publishedAt,
      id,
    );

    const updatedRecord = db
      .prepare(
        `
        SELECT p.*, ct.directory
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.id = ?
      `,
      )
      .get(id) as unknown as PostSyncRecord;

    if (nextStatus === 'published') {
      const syncedPath = syncPostToDocusaurus(config.docsDir, updatedRecord);
      db.prepare('UPDATE posts SET file_path = ? WHERE id = ?').run(syncedPath, id);
      onDocsChanged?.();
    } else if (
      user.role !== 'contributor' &&
      existing.status === 'published' &&
      existing.file_path
    ) {
      removePostFromDocusaurus(config.docsDir, existing.file_path);
      onDocsChanged?.();
    }

    saveRevision(
      id,
      {
        title: d.title ?? existing.title,
        excerpt: d.excerpt ?? existing.excerpt,
        body_mdx: d.body_mdx ?? existing.body_mdx,
        frontmatter_json: d.frontmatter_json ?? existing.frontmatter_json,
        status: nextStatus,
      },
      user.id,
      user.role === 'contributor' ? 'Contributor edit (pending review)' : 'Updated post',
    );

    if (nextStatus === 'pending_approval') {
      notifier?.notifyAsync(
        'submission',
        'Post Edit Pending Approval',
        `${user.username} edited "${d.title ?? existing.title}" and submitted it for review.`,
        'info',
      );
    }

    recordAudit(
      db,
      user,
      'post.update',
      'post',
      id,
      `Updated "${d.title ?? existing.title}" (${nextStatus})`,
    );

    const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    res.json({post: updated});
  });

  // Contributor submits a draft for approval
  router.post('/posts/:id/submit', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const post = db
      .prepare('SELECT id, author_id, status FROM posts WHERE id = ?')
      .get(id) as {id: number; author_id: number | null; status: string} | undefined;
    if (!post) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    if (req.user!.role === 'contributor' && post.author_id !== req.user!.id) {
      res.status(403).json({error: 'You can only submit your own drafts.'});
      return;
    }
    db.prepare(
      "UPDATE posts SET status = 'pending_approval', updated_at = datetime('now') WHERE id = ?",
    ).run(id);
    res.json({post: db.prepare('SELECT * FROM posts WHERE id = ?').get(id)});
  });

  // Moderator / Admin approves & publishes or rejects a pending contributor post
  router.post(
    '/posts/:id/review',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const parsed = reviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid review decision.'});
        return;
      }

      const post = db
        .prepare(
          `
          SELECT p.*, ct.directory
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          WHERE p.id = ?
        `,
        )
        .get(id) as (PostSyncRecord & {content_type_id: number}) | undefined;

      if (!post) {
        res.status(404).json({error: 'Post not found.'});
        return;
      }
      if (!hasContentPermission(db, req.user!.role, post.content_type_id, 'can_moderate')) {
        res.status(403).json({error: 'No moderation permission for this content type.'});
        return;
      }

      const {decision, review_notes} = parsed.data;
      const newStatus = decision === 'reject' ? 'rejected' : 'published';
      const publishedAt =
        newStatus === 'published' ? new Date().toISOString() : null;

      db.prepare(
        `
        UPDATE posts
        SET status = ?, reviewer_id = ?, review_notes = ?,
            published_at = COALESCE(?, published_at), updated_at = datetime('now')
        WHERE id = ?
      `,
      ).run(newStatus, req.user!.id, review_notes, publishedAt, id);

      if (newStatus === 'published') {
        post.status = 'published';
        const syncedPath = syncPostToDocusaurus(config.docsDir, post);
        db.prepare('UPDATE posts SET file_path = ? WHERE id = ?').run(syncedPath, id);
        onDocsChanged?.();
      }

      saveRevision(
        id,
        {
          title: post.title,
          excerpt: post.excerpt,
          body_mdx: post.body_mdx,
          frontmatter_json: post.frontmatter_json,
          status: newStatus,
        },
        req.user!.id,
        decision === 'reject'
          ? `Rejected: ${review_notes || 'Changes requested'}`
          : 'Approved & published',
      );

      notifier?.notifyAsync(
        'review',
        decision === 'reject' ? 'Post Rejected' : 'Post Approved & Published',
        `${req.user!.username} ${decision === 'reject' ? 'rejected' : 'approved'} "${post.title}".`,
        decision === 'reject' ? 'warning' : 'success',
      );

      recordAudit(
        db,
        req.user,
        decision === 'reject' ? 'post.reject' : 'post.approve',
        'post',
        id,
        `${decision} "${post.title}"`,
      );

      res.json({post: db.prepare('SELECT * FROM posts WHERE id = ?').get(id)});
    },
  );

  // --- Revision History & One-Click Restore ---
  router.get('/posts/:id/revisions', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const revisions = db
      .prepare(
        `
        SELECT r.*, u.username as edited_by_username
        FROM post_revisions r
        LEFT JOIN users u ON u.id = r.edited_by
        WHERE r.post_id = ?
        ORDER BY r.id DESC
        LIMIT 30
      `,
      )
      .all(id);
    res.json({revisions});
  });

  router.post(
    '/posts/:id/revisions/:revId/restore',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const postId = Number(req.params.id);
      const revId = Number(req.params.revId);

      const rev = db
        .prepare('SELECT * FROM post_revisions WHERE id = ? AND post_id = ?')
        .get(revId, postId) as
        | {
            id: number;
            title: string;
            excerpt: string;
            body_mdx: string;
            frontmatter_json: string;
            status: string;
          }
        | undefined;

      if (!rev) {
        res.status(404).json({error: 'Revision not found.'});
        return;
      }

      db.prepare(
        `
        UPDATE posts
        SET title = ?, excerpt = ?, body_mdx = ?, frontmatter_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `,
      ).run(rev.title, rev.excerpt, rev.body_mdx, rev.frontmatter_json, postId);

      const post = db
        .prepare(
          `
          SELECT p.*, ct.directory
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          WHERE p.id = ?
        `,
        )
        .get(postId) as unknown as PostSyncRecord;

      if (post.status === 'published') {
        const syncedPath = syncPostToDocusaurus(config.docsDir, post);
        db.prepare('UPDATE posts SET file_path = ? WHERE id = ?').run(syncedPath, postId);
        onDocsChanged?.();
      }

      saveRevision(
        postId,
        {
          title: rev.title,
          excerpt: rev.excerpt,
          body_mdx: rev.body_mdx,
          frontmatter_json: rev.frontmatter_json,
          status: post.status,
        },
        req.user!.id,
        `Restored revision #${revId}`,
      );

      res.json({post: db.prepare('SELECT * FROM posts WHERE id = ?').get(postId)});
    },
  );

  router.delete('/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db
      .prepare('SELECT id, content_type_id, author_id, file_path FROM posts WHERE id = ?')
      .get(id) as
      | {id: number; content_type_id: number; author_id: number | null; file_path: string}
      | undefined;

    if (!existing) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    const user = req.user!;
    const canDelete = hasContentPermission(
      db,
      user.role,
      existing.content_type_id,
      'can_delete',
    );
    if (!canDelete && !(user.role === 'contributor' && existing.author_id === user.id)) {
      res.status(403).json({error: 'You do not have permission to delete this post.'});
      return;
    }

    db.prepare('DELETE FROM posts WHERE id = ?').run(id);
    if (existing.file_path) {
      removePostFromDocusaurus(config.docsDir, existing.file_path);
      onDocsChanged?.();
    }
    res.json({ok: true});
  });

  // --- Pre-Build MDX Syntax Validator (#8) ---
  router.post('/posts/validate-mdx', requireAuth, (req, res) => {
    const bodyMdx = typeof req.body?.body_mdx === 'string' ? req.body.body_mdx : '';
    res.json(validateMdxContent(bodyMdx));
  });

  // --- Fast Full-Text & Faceted Search (SQLite FTS5) ---
  const searchLimiter = createAuthRateLimiter(
    60,
    60 * 1000,
    'Too many search requests. Please wait a moment.',
  );
  router.get('/search', searchLimiter, (req: AuthedRequest, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const contentType =
      typeof req.query.content_type === 'string' ? req.query.content_type : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const commentsOnly =
      req.query.comments_enabled === 'true'
        ? 1
        : req.query.comments_enabled === 'false'
          ? 0
          : null;

    const filters: string[] = [];
    const params: (string | number)[] = [];

    if (!req.user) {
      filters.push("p.status = 'published'");
    } else if (status) {
      filters.push('p.status = ?');
      params.push(status);
    }

    if (contentType) {
      filters.push('ct.slug = ?');
      params.push(contentType);
    }
    if (commentsOnly !== null) {
      filters.push('p.comments_enabled = ?');
      params.push(commentsOnly);
    }

    const ftsQuery = rawQuery ? sanitizeFtsQuery(rawQuery) : '';
    let results: unknown[] = [];

    if (ftsQuery) {
      const extraWhere = filters.length > 0 ? `AND ${filters.join(' AND ')}` : '';
      results = db
        .prepare(
          `
          SELECT p.id, p.slug, p.title, p.excerpt, p.frontmatter_json, p.status, p.comments_enabled,
                 p.updated_at, ct.name as content_type_name, ct.slug as content_type_slug,
                 u.username as author_username,
                 snippet(posts_fts, 2, '<mark>', '</mark>', '...', 24) as snippet,
                 bm25(posts_fts, 5.0, 2.0, 1.0, 3.0) as rank
          FROM posts_fts
          JOIN posts p ON p.id = posts_fts.rowid
          JOIN content_types ct ON ct.id = p.content_type_id
          LEFT JOIN users u ON u.id = p.author_id
          WHERE posts_fts MATCH ?
          ${extraWhere}
          ORDER BY rank ASC
          LIMIT 50
        `,
        )
        .all(ftsQuery, ...params);
    } else {
      const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
      results = db
        .prepare(
          `
          SELECT p.id, p.slug, p.title, p.excerpt, p.frontmatter_json, p.status, p.comments_enabled,
                 p.updated_at, ct.name as content_type_name, ct.slug as content_type_slug,
                 u.username as author_username,
                 p.excerpt as snippet
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          LEFT JOIN users u ON u.id = p.author_id
          ${whereClause}
          ORDER BY p.updated_at DESC
          LIMIT 50
        `,
        )
        .all(...params);
    }

    if (rawQuery) {
      db.prepare(
        "INSERT INTO analytics_events (path, event_type, query, results_count) VALUES ('/search', 'search', ?, ?)",
      ).run(rawQuery.slice(0, 120), results.length);
    }

    // Facet counts for instant faceted filtering
    const byType = db
      .prepare(
        `
        SELECT ct.slug, ct.name, COUNT(p.id) as count
        FROM content_types ct
        LEFT JOIN posts p ON p.content_type_id = ct.id
        GROUP BY ct.id
        ORDER BY count DESC
      `,
      )
      .all();

    const byStatus = db
      .prepare(
        `
        SELECT status, COUNT(*) as count
        FROM posts
        GROUP BY status
      `,
      )
      .all();

    res.json({
      query: rawQuery,
      total: results.length,
      results,
      facets: {
        contentTypes: byType,
        statuses: byStatus,
      },
    });
  });

  return router;
}
