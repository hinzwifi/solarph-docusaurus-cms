import {execFile} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {Router} from 'express';
import {z} from 'zod';
import type {AppConfig} from '../config.js';
import type {DbClient} from '../db/database.js';
import {
  createAuthRateLimiter,
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {recordAudit} from '../services/audit.js';
import type {SecretBox} from '../services/crypto.js';
import type {AppriseNotifier} from '../services/notifier.js';
import type {StorageService} from '../services/storage.js';

const execFileAsync = promisify(execFile);

const permissionUpdateSchema = z.object({
  role: z.enum(['admin', 'moderator', 'contributor']),
  content_type_id: z.number().int().positive(),
  can_create: z.boolean(),
  can_read: z.boolean(),
  can_update: z.boolean(),
  can_delete: z.boolean(),
  can_publish: z.boolean(),
  can_moderate: z.boolean(),
});

const commentCreateSchema = z.object({
  post_id: z.number().int().positive().optional(),
  post_slug: z.string().trim().min(1).optional(),
  parent_id: z.number().int().positive().nullable().optional(),
  author_name: z.string().trim().min(1).max(80),
  author_email: z.string().trim().email().optional().or(z.literal('')),
  avatar_seed: z.string().trim().max(120).optional().default(''),
  body: z.string().trim().min(1).max(2000),
});

const trackSchema = z.object({
  post_id: z.number().int().positive().optional(),
  path: z.string().trim().min(1).max(250),
  event_type: z.enum(['page_view', 'search', 'comment']).default('page_view'),
  query: z.string().max(120).default(''),
  referrer: z.string().max(250).default(''),
  results_count: z.number().int().min(0).default(0),
});

export function createOpsRoutes(
  db: DbClient,
  storage: StorageService,
  config: AppConfig,
  notifier?: AppriseNotifier,
  onDocsChanged?: () => void,
  secretBox?: SecretBox,
): Router {
  const router = Router();

  // --- Granular Permissions Matrix (Admin only) ---
  router.get('/permissions', requireRoles('admin'), (_req, res) => {
    const permissions = db
      .prepare(
        `
        SELECT p.*, ct.name as content_type_name, ct.slug as content_type_slug
        FROM permissions p
        JOIN content_types ct ON ct.id = p.content_type_id
        ORDER BY ct.id ASC, CASE p.role WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END
      `,
      )
      .all();
    res.json({permissions});
  });

  router.put(
    '/permissions',
    requireRoles('admin'),
    (req, res) => {
      const parsed = permissionUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid permission payload.'});
        return;
      }
      const d = parsed.data;
      if (d.role === 'admin') {
        res.status(400).json({error: 'Admin role always retains full permissions.'});
        return;
      }
      db.prepare(
        `
        INSERT INTO permissions
          (role, content_type_id, can_create, can_read, can_update, can_delete, can_publish, can_moderate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(role, content_type_id) DO UPDATE SET
          can_create = excluded.can_create,
          can_read = excluded.can_read,
          can_update = excluded.can_update,
          can_delete = excluded.can_delete,
          can_publish = excluded.can_publish,
          can_moderate = excluded.can_moderate
      `,
      ).run(
        d.role,
        d.content_type_id,
        d.can_create ? 1 : 0,
        d.can_read ? 1 : 0,
        d.can_update ? 1 : 0,
        d.can_delete ? 1 : 0,
        d.can_publish ? 1 : 0,
        d.can_moderate ? 1 : 0,
      );
      res.json({ok: true});
    },
  );

  // --- Comments (Per-post optional enable/disable) ---
  router.get('/comments', (req: AuthedRequest, res) => {
    const postIdParam = req.query.post_id ? Number(req.query.post_id) : null;
    const postSlug =
      typeof req.query.post_slug === 'string' ? req.query.post_slug.trim() : '';
    const voterSeed =
      typeof req.query.voter_seed === 'string' ? req.query.voter_seed.trim() : '';

    let resolvedPostId = postIdParam;
    let commentsEnabled = true;

    if (postSlug && !resolvedPostId) {
      const post = db
        .prepare('SELECT id, comments_enabled FROM posts WHERE slug = ?')
        .get(postSlug) as {id: number; comments_enabled: number} | undefined;
      if (!post) {
        res.json({comments: [], comments_enabled: false});
        return;
      }
      resolvedPostId = post.id;
      commentsEnabled = Boolean(post.comments_enabled);
    } else if (resolvedPostId) {
      const post = db
        .prepare('SELECT id, comments_enabled FROM posts WHERE id = ?')
        .get(resolvedPostId) as {id: number; comments_enabled: number} | undefined;
      if (post) {
        commentsEnabled = Boolean(post.comments_enabled);
      }
    }

    const isModerator =
      req.user && (req.user.role === 'admin' || req.user.role === 'moderator');

    if (resolvedPostId) {
      const sql = isModerator
        ? `
          SELECT c.*, p.title as post_title, p.slug as post_slug,
                 (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) as like_count,
                 EXISTS(SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.voter_seed = ?) as liked_by_me
          FROM comments c
          JOIN posts p ON p.id = c.post_id
          WHERE c.post_id = ?
          ORDER BY c.created_at ASC
        `
        : `
          SELECT c.id, c.post_id, c.parent_id, c.author_name, c.avatar_seed, c.body, c.status,
                 c.is_pinned, c.is_staff, c.report_count, c.created_at,
                 (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) as like_count,
                 EXISTS(SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.voter_seed = ?) as liked_by_me
          FROM comments c
          WHERE c.post_id = ? AND c.status = 'approved'
          ORDER BY c.is_pinned DESC, c.created_at ASC
        `;
      const comments = db.prepare(sql).all(voterSeed, resolvedPostId);
      res.json({comments, comments_enabled: commentsEnabled});
      return;
    }

    if (!isModerator) {
      res.status(400).json({error: 'Specify post_id or post_slug.'});
      return;
    }

    const allComments = db
      .prepare(
        `
        SELECT c.*, p.title as post_title, p.slug as post_slug, p.comments_enabled,
               (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) as like_count
        FROM comments c
        JOIN posts p ON p.id = c.post_id
        ORDER BY c.created_at DESC
        LIMIT 300
      `,
      )
      .all();
    res.json({comments: allComments});
  });

  const commentLimiter = createAuthRateLimiter(12, 10 * 60 * 1000);

  router.post('/comments', commentLimiter, (req: AuthedRequest, res) => {
    const parsed = commentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid comment.'});
      return;
    }
    const d = parsed.data;
    const post = d.post_id
      ? (db
          .prepare('SELECT id, comments_enabled, status FROM posts WHERE id = ?')
          .get(d.post_id) as {id: number; comments_enabled: number; status: string} | undefined)
      : d.post_slug
        ? (db
            .prepare('SELECT id, comments_enabled, status FROM posts WHERE slug = ?')
            .get(d.post_slug) as {id: number; comments_enabled: number; status: string} | undefined)
        : undefined;

    if (!post) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    if (!post.comments_enabled) {
      res.status(403).json({error: 'Comments are disabled for this post.'});
      return;
    }

    const authorName = req.user?.username || d.author_name;
    const avatarSeed = d.avatar_seed || authorName;
    const isStaff =
      req.user && (req.user.role === 'admin' || req.user.role === 'moderator') ? 1 : 0;

    // Check muted anonymous device seeds
    if (!isStaff) {
      const muted = db
        .prepare('SELECT seed FROM muted_seeds WHERE seed = ?')
        .get(avatarSeed);
      if (muted) {
        res.status(403).json({error: 'Commenting has been restricted for this device.'});
        return;
      }
    }

    // Check optional spam keyword filter from CMS settings
    let commentStatus: 'approved' | 'pending' = 'approved';
    if (!isStaff) {
      const spamRow = db
        .prepare("SELECT value_json FROM cms_settings WHERE key = 'moderation'")
        .get() as {value_json: string} | undefined;
      if (spamRow) {
        try {
          const modCfg = JSON.parse(spamRow.value_json) as {spamKeywords?: string};
          const words = (modCfg.spamKeywords || '')
            .split(',')
            .map((w) => w.trim().toLowerCase())
            .filter(Boolean);
          const lowerBody = d.body.toLowerCase();
          if (words.some((w) => lowerBody.includes(w))) {
            commentStatus = 'pending';
          }
        } catch {
          // ignore
        }
      }
    }

    if (d.parent_id) {
      const parentComment = db
        .prepare('SELECT id, post_id FROM comments WHERE id = ?')
        .get(d.parent_id) as {id: number; post_id: number} | undefined;
      if (!parentComment || parentComment.post_id !== post.id) {
        res.status(400).json({error: 'Parent comment not found on this post.'});
        return;
      }
    }

    const info = db
      .prepare(
        `
        INSERT INTO comments (post_id, parent_id, user_id, author_name, author_email, avatar_seed, body, status, is_staff)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        post.id,
        d.parent_id ?? null,
        req.user?.id ?? null,
        authorName,
        req.user?.email || d.author_email || '',
        avatarSeed,
        d.body,
        commentStatus,
        isStaff,
      );

    db.prepare(
      "INSERT INTO analytics_events (post_id, path, event_type) VALUES (?, ?, 'comment')",
    ).run(post.id, `/posts/${post.id}`);

    notifier?.notifyAsync(
      'comment',
      'New Discussion Comment',
      `${authorName} commented: "${d.body.slice(0, 120)}"`,
      'info',
    );

    const created = db
      .prepare(
        'SELECT id, post_id, parent_id, author_name, avatar_seed, body, status, created_at, 0 as like_count, 0 as liked_by_me FROM comments WHERE id = ?',
      )
      .get(Number(info.lastInsertRowid));
    res.status(201).json({comment: created});
  });

  // Toggle like on a comment by anonymous voter_seed
  router.post('/comments/:id/like', (req, res) => {
    const id = Number(req.params.id);
    const voterSeed =
      typeof req.body?.voter_seed === 'string' ? req.body.voter_seed.trim() : '';
    if (!Number.isInteger(id) || id <= 0 || !voterSeed || voterSeed.length > 120) {
      res.status(400).json({error: 'Valid comment ID and voter_seed are required.'});
      return;
    }

    const exists = db.prepare('SELECT id FROM comments WHERE id = ?').get(id);
    if (!exists) {
      res.status(404).json({error: 'Comment not found.'});
      return;
    }

    const existing = db
      .prepare('SELECT id FROM comment_likes WHERE comment_id = ? AND voter_seed = ?')
      .get(id, voterSeed) as {id: number} | undefined;

    let liked = false;
    if (existing) {
      db.prepare('DELETE FROM comment_likes WHERE id = ?').run(existing.id);
      liked = false;
    } else {
      db.prepare(
        'INSERT INTO comment_likes (comment_id, voter_seed) VALUES (?, ?)',
      ).run(id, voterSeed);
      liked = true;
    }

    const countRow = db
      .prepare('SELECT COUNT(*) as c FROM comment_likes WHERE comment_id = ?')
      .get(id) as {c: number};

    res.json({
      comment_id: id,
      liked,
      like_count: countRow.c,
    });
  });

  router.patch(
    '/comments/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const id = Number(req.params.id);
      const status = req.body?.status;
      if (!['approved', 'pending', 'spam'].includes(status)) {
        res.status(400).json({error: 'Invalid comment status.'});
        return;
      }
      const result = db
        .prepare('UPDATE comments SET status = ? WHERE id = ?')
        .run(status, id);
      if (result.changes === 0) {
        res.status(404).json({error: 'Comment not found.'});
        return;
      }
      res.json({comment: db.prepare('SELECT * FROM comments WHERE id = ?').get(id)});
    },
  );

  router.delete(
    '/comments/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const id = Number(req.params.id);
      const result = db.prepare('DELETE FROM comments WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({error: 'Comment not found.'});
        return;
      }
      res.json({ok: true});
    },
  );

  // --- Analytics ---
  const trackLimiter = createAuthRateLimiter(
    120,
    60 * 1000,
    'Rate limit exceeded for analytics tracking.',
  );
  router.post('/analytics/track', trackLimiter, (req, res) => {
    const parsed = trackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid analytics payload.'});
      return;
    }
    const d = parsed.data;
    let cleanRef = '';
    if (d.referrer) {
      try {
        cleanRef = new URL(d.referrer).hostname.slice(0, 120);
      } catch {
        cleanRef = d.referrer.slice(0, 120);
      }
    }
    db.prepare(
      `
      INSERT INTO analytics_events (post_id, path, event_type, query, referrer, results_count)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    ).run(d.post_id ?? null, d.path, d.event_type, d.query, cleanRef, d.results_count);
    res.status(202).json({ok: true});
  });

  router.get('/analytics/summary', requireAuth, (_req, res) => {
    const totals = {
      posts: (db.prepare('SELECT COUNT(*) as c FROM posts').get() as {c: number}).c,
      published: (
        db.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'published'").get() as {c: number}
      ).c,
      pendingApprovals: (
        db
          .prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'pending_approval'")
          .get() as {c: number}
      ).c,
      scheduled: (
        db.prepare("SELECT COUNT(*) as c FROM schedules WHERE status = 'active'").get() as {c: number}
      ).c,
      media: (db.prepare('SELECT COUNT(*) as c FROM media').get() as {c: number}).c,
      comments: (db.prepare('SELECT COUNT(*) as c FROM comments').get() as {c: number}).c,
      pageViews: (
        db
          .prepare("SELECT COUNT(*) as c FROM analytics_events WHERE event_type = 'page_view'")
          .get() as {c: number}
      ).c,
      searches: (
        db
          .prepare("SELECT COUNT(*) as c FROM analytics_events WHERE event_type = 'search'")
          .get() as {c: number}
      ).c,
      users: (db.prepare('SELECT COUNT(*) as c FROM users').get() as {c: number}).c,
    };

    const dailyViews = db
      .prepare(
        `
        SELECT substr(created_at, 1, 10) as day, COUNT(*) as count
        FROM analytics_events
        WHERE event_type = 'page_view'
        GROUP BY day
        ORDER BY day DESC
        LIMIT 30
      `,
      )
      .all();

    const topPaths = db
      .prepare(
        `
        SELECT path, COUNT(*) as views
        FROM analytics_events
        WHERE event_type = 'page_view'
        GROUP BY path
        ORDER BY views DESC
        LIMIT 10
      `,
      )
      .all();

    const topReferrers = db
      .prepare(
        `
        SELECT referrer, COUNT(*) as views
        FROM analytics_events
        WHERE event_type = 'page_view' AND referrer != ''
        GROUP BY referrer
        ORDER BY views DESC
        LIMIT 10
      `,
      )
      .all();

    const topSearches = db
      .prepare(
        `
        SELECT query, COUNT(*) as count
        FROM analytics_events
        WHERE event_type = 'search' AND query != ''
        GROUP BY query
        ORDER BY count DESC
        LIMIT 10
      `,
      )
      .all();

    const zeroResultSearches = db
      .prepare(
        `
        SELECT lower(trim(query)) as query, COUNT(*) as count, MAX(created_at) as last_seen
        FROM analytics_events
        WHERE event_type = 'search' AND query != '' AND results_count = 0
        GROUP BY lower(trim(query))
        ORDER BY count DESC, last_seen DESC
        LIMIT 15
      `,
      )
      .all();

    const feedbackTotals = db
      .prepare(
        `
        SELECT
          SUM(CASE WHEN helpful = 1 THEN 1 ELSE 0 END) as helpfulCount,
          SUM(CASE WHEN helpful = 0 THEN 1 ELSE 0 END) as notHelpfulCount
        FROM post_feedback
      `,
      )
      .get() as {helpfulCount: number | null; notHelpfulCount: number | null};

    const recentFeedback = db
      .prepare(
        `
        SELECT pf.id, pf.helpful, pf.note, pf.created_at, p.title as post_title, p.slug as post_slug
        FROM post_feedback pf
        JOIN posts p ON p.id = pf.post_id
        WHERE pf.note != ''
        ORDER BY pf.created_at DESC
        LIMIT 15
      `,
      )
      .all();

    res.json({
      totals,
      dailyViews: [...dailyViews].reverse(),
      topPaths,
      topReferrers,
      topSearches,
      zeroResultSearches,
      feedback: {
        helpfulCount: feedbackTotals?.helpfulCount || 0,
        notHelpfulCount: feedbackTotals?.notHelpfulCount || 0,
        recentNotes: recentFeedback,
      },
    });
  });

  // --- Article Reactions ("Was This Helpful?") ---
  router.get('/feedback', (req, res) => {
    const postSlug =
      typeof req.query.post_slug === 'string' ? req.query.post_slug.trim() : '';
    const voterSeed =
      typeof req.query.voter_seed === 'string' ? req.query.voter_seed.trim() : '';

    if (!postSlug) {
      res.json({helpful: 0, notHelpful: 0, myVote: null});
      return;
    }

    const post = db
      .prepare('SELECT id FROM posts WHERE slug = ?')
      .get(postSlug) as {id: number} | undefined;
    if (!post) {
      res.json({helpful: 0, notHelpful: 0, myVote: null});
      return;
    }

    const counts = db
      .prepare(
        `
        SELECT
          SUM(CASE WHEN helpful = 1 THEN 1 ELSE 0 END) as helpful,
          SUM(CASE WHEN helpful = 0 THEN 1 ELSE 0 END) as notHelpful
        FROM post_feedback
        WHERE post_id = ?
      `,
      )
      .get(post.id) as {helpful: number | null; notHelpful: number | null};

    const mine = voterSeed
      ? (db
          .prepare('SELECT helpful FROM post_feedback WHERE post_id = ? AND voter_seed = ?')
          .get(post.id, voterSeed) as {helpful: number} | undefined)
      : undefined;

    res.json({
      helpful: counts?.helpful || 0,
      notHelpful: counts?.notHelpful || 0,
      myVote: mine ? Boolean(mine.helpful) : null,
    });
  });

  router.post('/feedback', (req, res) => {
    const postSlug =
      typeof req.body?.post_slug === 'string' ? req.body.post_slug.trim() : '';
    const voterSeed =
      typeof req.body?.voter_seed === 'string' ? req.body.voter_seed.trim() : '';
    const helpful = Boolean(req.body?.helpful);
    const note =
      typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';

    if (!postSlug || !voterSeed || voterSeed.length > 120) {
      res.status(400).json({error: 'post_slug and voter_seed are required.'});
      return;
    }

    const post = db
      .prepare('SELECT id FROM posts WHERE slug = ?')
      .get(postSlug) as {id: number} | undefined;
    if (!post) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    db.prepare(
      `
      INSERT INTO post_feedback (post_id, voter_seed, helpful, note)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(post_id, voter_seed) DO UPDATE SET
        helpful = excluded.helpful,
        note = CASE WHEN excluded.note != '' THEN excluded.note ELSE post_feedback.note END,
        created_at = datetime('now')
    `,
    ).run(post.id, voterSeed, helpful ? 1 : 0, note);

    const counts = db
      .prepare(
        `
        SELECT
          SUM(CASE WHEN helpful = 1 THEN 1 ELSE 0 END) as helpful,
          SUM(CASE WHEN helpful = 0 THEN 1 ELSE 0 END) as notHelpful
        FROM post_feedback
        WHERE post_id = ?
      `,
      )
      .get(post.id) as {helpful: number | null; notHelpful: number | null};

    res.json({
      helpful: counts?.helpful || 0,
      notHelpful: counts?.notHelpful || 0,
      myVote: helpful,
    });
  });

  // --- Audit Log (Admin & Moderator) ---
  router.get('/audit-logs', requireRoles('admin', 'moderator'), (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const logs = q
      ? db
          .prepare(
            `
            SELECT * FROM audit_logs
            WHERE actor_username LIKE ? OR action LIKE ? OR details LIKE ?
            ORDER BY id DESC
            LIMIT 150
          `,
          )
          .all(`%${q}%`, `%${q}%`, `%${q}%`)
      : db
          .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150')
          .all();
    res.json({logs});
  });

  // --- Automated SQLite + Docs Backup (Admin only) ---
  async function createBackupArchive(destPath: string): Promise<number> {
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docscms-bkp-'));
    try {
      const dbSnap = path.join(stageDir, 'cms.db');
      // Escape single quotes safely for SQLite VACUUM INTO
      const escapedSnap = dbSnap.replace(/'/g, "''");
      db.exec(`VACUUM INTO '${escapedSnap}'`);

      const tarArgs = ['-czf', destPath, '-C', stageDir, 'cms.db'];
      if (fs.existsSync(config.docsDir)) {
        tarArgs.push('-C', path.dirname(config.docsDir), path.basename(config.docsDir));
      }
      const brandingPath = path.join(config.repoRoot, 'site-branding.json');
      if (fs.existsSync(brandingPath)) {
        tarArgs.push('-C', config.repoRoot, 'site-branding.json');
      }
      await execFileAsync('tar', tarArgs);
      return fs.statSync(destPath).size;
    } finally {
      fs.rmSync(stageDir, {recursive: true, force: true});
    }
  }

  const backupsDir = path.join(path.dirname(config.dbPath), 'backups');

  router.get('/backups', requireRoles('admin'), (_req, res) => {
    fs.mkdirSync(backupsDir, {recursive: true});
    const files = fs
      .readdirSync(backupsDir)
      .filter((f) => f.endsWith('.tar.gz'))
      .map((name) => {
        const full = path.join(backupsDir, name);
        const stat = fs.statSync(full);
        let sha256 = '';
        try {
          sha256 = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
        } catch {
          sha256 = '';
        }
        return {
          filename: name,
          size_bytes: stat.size,
          sha256,
          created_at: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({backups: files});
  });

  // --- SEO & Build Production Settings (Feature #3 & #5) ---
  router.get('/seo/settings', requireAuth, (_req, res) => {
    const robotsRow = db
      .prepare("SELECT value_json FROM cms_settings WHERE key = 'robots_txt'")
      .get() as {value_json: string} | undefined;
    const minifyRow = db
      .prepare("SELECT value_json FROM cms_settings WHERE key = 'build_minify'")
      .get() as {value_json: string} | undefined;

    let robotsTxt = `User-agent: *\nAllow: /\nSitemap: ${config.siteUrl.replace(/\/+$/, '')}/sitemap.xml\n`;
    if (robotsRow?.value_json) {
      try {
        robotsTxt = JSON.parse(robotsRow.value_json);
      } catch {
        robotsTxt = robotsRow.value_json;
      }
    }
    const buildMinify =
      minifyRow?.value_json === 'true' || minifyRow?.value_json === '"true"';

    res.json({
      robotsTxt,
      buildMinify,
      siteUrl: config.siteUrl,
    });
  });

  router.put('/seo/settings', requireRoles('admin'), (req: AuthedRequest, res) => {
    const robotsTxt =
      typeof req.body?.robotsTxt === 'string' ? req.body.robotsTxt.slice(0, 4000) : null;
    const buildMinify =
      typeof req.body?.buildMinify === 'boolean' ? req.body.buildMinify : null;

    if (robotsTxt !== null) {
      db.prepare(
        `
        INSERT INTO cms_settings (key, value_json, updated_at)
        VALUES ('robots_txt', ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
      `,
      ).run(JSON.stringify(robotsTxt));
    }
    if (buildMinify !== null) {
      db.prepare(
        `
        INSERT INTO cms_settings (key, value_json, updated_at)
        VALUES ('build_minify', ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
      `,
      ).run(JSON.stringify(buildMinify));
    }
    recordAudit(
      db,
      req.user,
      'seo.update',
      'settings',
      'seo',
      'Updated robots.txt / production build settings',
    );
    res.json({ok: true});
  });

  router.post('/backups/create', requireRoles('admin'), async (req: AuthedRequest, res) => {
    try {
      fs.mkdirSync(backupsDir, {recursive: true});
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `docscms-backup-${stamp}.tar.gz`;
      const destPath = path.join(backupsDir, filename);
      const sizeBytes = await createBackupArchive(destPath);
      recordAudit(
        db,
        req.user,
        'backup.create',
        'backup',
        filename,
        `Created hot SQLite + docs snapshot (${Math.round(sizeBytes / 1024)} KB)`,
      );
      res.status(201).json({filename, size_bytes: sizeBytes});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Backup creation failed.',
      });
    }
  });

  router.get('/backups/download', requireRoles('admin'), async (req: AuthedRequest, res) => {
    const tmpFile = path.join(
      os.tmpdir(),
      `docscms-backup-${Date.now()}.tar.gz`,
    );
    try {
      await createBackupArchive(tmpFile);
      recordAudit(db, req.user, 'backup.download', 'backup', 'live', 'Downloaded full backup');
      res.download(tmpFile, `docscms-backup-${new Date().toISOString().slice(0, 10)}.tar.gz`, () => {
        fs.rmSync(tmpFile, {force: true});
      });
    } catch (err) {
      fs.rmSync(tmpFile, {force: true});
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Backup download failed.',
      });
    }
  });

  router.get('/backups/:filename', requireRoles('admin'), (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName.endsWith('.tar.gz')) {
      res.status(400).json({error: 'Invalid backup filename.'});
      return;
    }
    const fullPath = path.resolve(backupsDir, safeName);
    if (!fullPath.startsWith(path.resolve(backupsDir)) || !fs.existsSync(fullPath)) {
      res.status(404).json({error: 'Backup not found.'});
      return;
    }
    res.download(fullPath, safeName);
  });

  // --- Configurable CMS Settings (Branding + Apprise + Site) ---
  router.get('/settings', requireAuth, (_req, res) => {
    const rows = db.prepare('SELECT key, value_json FROM cms_settings').all() as {
      key: string;
      value_json: string;
    }[];
    const settings: Record<string, unknown> = {};
    for (const r of rows) {
      try {
        settings[r.key] = JSON.parse(r.value_json);
      } catch {
        settings[r.key] = r.value_json;
      }
    }

    // Load current site-branding.json if present
    const brandingPath = path.join(config.repoRoot, 'site-branding.json');
    if (!settings.branding && fs.existsSync(brandingPath)) {
      try {
        settings.branding = JSON.parse(fs.readFileSync(brandingPath, 'utf-8'));
      } catch {
        // ignore
      }
    }

    res.json({
      settings,
      apprise: notifier?.getConfig() || null,
      storage: storage.getProviderSummary(),
    });
  });

  router.put('/settings', requireRoles('admin'), (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Invalid settings object.'});
      return;
    }
    const upsert = db.prepare(`
      INSERT INTO cms_settings (key, value_json, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = datetime('now')
    `);
    for (const [key, value] of Object.entries(body)) {
      if (!/^[a-z0-9_-]{1,40}$/i.test(key)) continue;
      if (key === 'apprise' && value && typeof value === 'object' && secretBox) {
        const ap = {...(value as Record<string, unknown>)};
        if (typeof ap.urls === 'string') {
          if (ap.urls === '••••••••') {
            // Preserve existing encrypted URLs when masked placeholder submitted
            const existingRow = db
              .prepare("SELECT value_json FROM cms_settings WHERE key = 'apprise'")
              .get() as {value_json: string} | undefined;
            if (existingRow) {
              try {
                const prev = JSON.parse(existingRow.value_json) as {urls?: string};
                ap.urls = prev.urls || '';
              } catch {
                ap.urls = '';
              }
            }
          } else if (ap.urls.trim()) {
            ap.urls = secretBox.encrypt(ap.urls.trim());
          }
        }
        upsert.run(key, JSON.stringify(ap));
        continue;
      }
      upsert.run(key, JSON.stringify(value));
    }

    if (body.branding && typeof body.branding === 'object') {
      const b = body.branding as Record<string, string>;
      const brandingPath = path.join(config.repoRoot, 'site-branding.json');
      try {
        fs.writeFileSync(
          brandingPath,
          `${JSON.stringify(body.branding, null, 2)}\n`,
          'utf-8',
        );
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? `Failed to write site-branding.json: ${err.message}`
              : 'Failed to write site-branding.json.',
        });
        return;
      }
      // #11 Sync WCAG-adaptive brand primary color + shade scale + adaptive hero text ink to custom.css
      if (b.primaryColor && /^#[0-9a-fA-F]{6}$/.test(b.primaryColor)) {
        const customCssPath = path.join(config.repoRoot, 'src', 'css', 'custom.css');
        try {
          if (fs.existsSync(customCssPath)) {
            const hex = b.primaryColor;
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const bl = parseInt(hex.slice(5, 7), 16);
            const adjust = (delta: number) => {
              const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
              const rr = clamp(r + delta).toString(16).padStart(2, '0');
              const gg = clamp(g + delta).toString(16).padStart(2, '0');
              const bb = clamp(bl + delta).toString(16).padStart(2, '0');
              return `#${rr}${gg}${bb}`;
            };
            // WCAG 2.1 relative luminance for automatic readable hero text
            const srgb = [r, g, bl].map((c) => {
              const v = c / 255;
              return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            });
            const lum = 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
            const contrastWhite = 1.05 / (lum + 0.05);
            const contrastDark = (lum + 0.05) / 0.05;
            const heroInk = contrastWhite >= contrastDark ? '#ffffff' : '#0f172a';
            const heroSubInk =
              contrastWhite >= contrastDark
                ? 'rgba(255, 255, 255, 0.9)'
                : 'rgba(15, 23, 42, 0.85)';
            const heroBtnBg = contrastWhite >= contrastDark ? '#ffffff' : '#0f172a';
            const heroBtnText = contrastWhite >= contrastDark ? '#0f172a' : '#ffffff';

            const css = fs.readFileSync(customCssPath, 'utf-8');
            const markerStart = '/* CMS-BRAND-START */';
            const markerEnd = '/* CMS-BRAND-END */';
            const block = `${markerStart}
:root {
  --ifm-color-primary: ${hex};
  --ifm-color-primary-dark: ${adjust(-18)};
  --ifm-color-primary-darker: ${adjust(-30)};
  --ifm-color-primary-darkest: ${adjust(-48)};
  --ifm-color-primary-light: ${adjust(18)};
  --ifm-color-primary-lighter: ${adjust(32)};
  --ifm-color-primary-lightest: ${adjust(52)};
  --cms-hero-text: ${heroInk};
  --cms-hero-subtext: ${heroSubInk};
  --cms-hero-btn-bg: ${heroBtnBg};
  --cms-hero-btn-text: ${heroBtnText};
}
[data-theme='dark'] {
  --ifm-color-primary: ${adjust(26)};
  --ifm-color-primary-dark: ${hex};
  --ifm-color-primary-darker: ${adjust(-16)};
  --ifm-color-primary-darkest: ${adjust(-32)};
  --ifm-color-primary-light: ${adjust(44)};
  --ifm-color-primary-lighter: ${adjust(58)};
  --ifm-color-primary-lightest: ${adjust(74)};
}
${markerEnd}`;
            const startIdx = css.indexOf(markerStart);
            const endIdx = css.indexOf(markerEnd);
            const nextCss =
              startIdx !== -1 && endIdx !== -1 && endIdx > startIdx
                ? `${css.slice(0, startIdx)}${block}${css.slice(endIdx + markerEnd.length)}`
                : `${css.trimEnd()}\n\n${block}\n`;
            fs.writeFileSync(customCssPath, nextCss, 'utf-8');
          }
        } catch {
          // Do not fail branding save if custom.css is read-only
        }
      }
      // #5 Sync Custom CSS overrides to Docusaurus custom.css if provided
      if (typeof b.customCss === 'string') {
        const customCssPath = path.join(config.repoRoot, 'src', 'css', 'custom.css');
        try {
          if (fs.existsSync(customCssPath)) {
            const css = fs.readFileSync(customCssPath, 'utf-8');
            const cStart = '/* CMS-CUSTOM-CSS-START */';
            const cEnd = '/* CMS-CUSTOM-CSS-END */';
            const block = `${cStart}\n${b.customCss.trim()}\n${cEnd}`;
            const sIdx = css.indexOf(cStart);
            const eIdx = css.indexOf(cEnd);
            const nextCss =
              sIdx !== -1 && eIdx !== -1 && eIdx > sIdx
                ? `${css.slice(0, sIdx)}${block}${css.slice(eIdx + cEnd.length)}`
                : `${css.trimEnd()}\n\n${block}\n`;
            fs.writeFileSync(customCssPath, nextCss, 'utf-8');
          }
        } catch {
          // ignore if custom.css is read-only
        }
      }
      onDocsChanged?.();
    }

    res.json({ok: true});
  });

  router.post(
    '/notifications/test',
    requireRoles('admin'),
    async (_req, res) => {
      if (!notifier) {
        res.status(500).json({error: 'Notifier not initialized.'});
        return;
      }
      const result = await notifier.send(
        'Docusaurus CMS Test Notification',
        'Apprise notifications are connected and working.',
        'success',
        true,
      );
      if (!result.ok) {
        res.status(400).json({error: result.detail});
        return;
      }
      res.json(result);
    },
  );

  return router;
}
