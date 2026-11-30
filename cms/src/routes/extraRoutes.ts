import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {Router} from 'express';
import {z} from 'zod';
import type {AppConfig} from '../config.js';
import type {DbClient} from '../db/database.js';
import {
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {recordAudit} from '../services/audit.js';
import {
  removePostFromDocusaurus,
  syncPostToDocusaurus,
  type PostSyncRecord,
} from '../services/docusaurusSync.js';
import type {AppriseNotifier} from '../services/notifier.js';

const execFileAsync = promisify(execFile);

function digestApiKey(raw: string): string {
  return crypto.createHash('blake2b512').update(raw).digest('hex');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createExtraRoutes(
  db: DbClient,
  config: AppConfig,
  notifier?: AppriseNotifier,
  onDocsChanged?: () => void,
): Router {
  const router = Router();

  // --- #2 Shareable Draft Preview ---
  router.post('/posts/:id/preview-token', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const token = crypto.randomBytes(18).toString('base64url');
    const info = db
      .prepare('UPDATE posts SET preview_token = ? WHERE id = ?')
      .run(token, id);
    if (info.changes === 0) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    res.json({token, previewUrl: `/api/preview/${token}`});
  });

  router.get('/preview/:token', (req, res) => {
    const token = String(req.params.token || '');
    const post = db
      .prepare(
        `
        SELECT p.id, p.title, p.slug, p.excerpt, p.body_mdx, p.status, p.updated_at,
               ct.name as content_type_name, u.username as author_username
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        LEFT JOIN users u ON u.id = p.author_id
        WHERE p.preview_token = ?
      `,
      )
      .get(token);
    if (!post) {
      res.status(404).json({error: 'Draft preview link not found or expired.'});
      return;
    }
    res.json({post});
  });

  // --- #3 Discussion Moderation: Pin, Report, Mute Seed ---
  router.patch(
    '/comments/:id/pin',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const row = db
        .prepare('SELECT id, is_pinned FROM comments WHERE id = ?')
        .get(id) as {id: number; is_pinned: number} | undefined;
      if (!row) {
        res.status(404).json({error: 'Comment not found.'});
        return;
      }
      const next = row.is_pinned ? 0 : 1;
      db.prepare('UPDATE comments SET is_pinned = ? WHERE id = ?').run(next, id);
      recordAudit(
        db,
        req.user,
        next ? 'comment.pin' : 'comment.unpin',
        'comment',
        id,
        next ? 'Pinned comment' : 'Unpinned comment',
      );
      res.json({ok: true, is_pinned: Boolean(next)});
    },
  );

  router.post('/comments/:id/report', (req, res) => {
    const id = Number(req.params.id);
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : 'Flagged by reader';
    const row = db
      .prepare('SELECT id, author_name, body, report_count FROM comments WHERE id = ?')
      .get(id) as {id: number; author_name: string; body: string; report_count: number} | undefined;
    if (!row) {
      res.status(404).json({error: 'Comment not found.'});
      return;
    }
    db.prepare('UPDATE comments SET report_count = report_count + 1 WHERE id = ?').run(id);
    notifier?.notifyAsync(
      'comment',
      'Comment Reported by Reader',
      `Comment #${id} by ${row.author_name} was flagged (${reason}): "${row.body.slice(0, 120)}"`,
      'warning',
    );
    res.json({ok: true, report_count: row.report_count + 1});
  });

  router.get('/comments/muted', requireRoles('admin', 'moderator'), (_req, res) => {
    const muted = db
      .prepare('SELECT * FROM muted_seeds ORDER BY created_at DESC')
      .all();
    res.json({muted});
  });

  router.post('/comments/muted', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const seed = String(req.body?.seed || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 200);
    if (!seed) {
      res.status(400).json({error: 'seed is required.'});
      return;
    }
    db.prepare(
      'INSERT OR REPLACE INTO muted_seeds (seed, reason) VALUES (?, ?)',
    ).run(seed, reason);
    recordAudit(db, req.user, 'comment.mute_seed', 'muted_seed', seed, reason || 'Muted anonymous user');
    res.status(201).json({ok: true});
  });

  router.delete(
    '/comments/muted/:seed',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const seed = String(req.params.seed || '');
      db.prepare('DELETE FROM muted_seeds WHERE seed = ?').run(seed);
      recordAudit(db, req.user, 'comment.unmute_seed', 'muted_seed', seed, 'Unmuted anonymous user');
      res.json({ok: true});
    },
  );

  // --- #4 301 Redirect Manager ---
  const redirectSchema = z.object({
    from_path: z.string().trim().min(1).max(240),
    to_path: z.string().trim().min(1).max(400),
    status_code: z.number().int().min(301).max(308).default(301),
  });

  router.get('/redirects', requireRoles('admin', 'moderator'), (_req, res) => {
    const redirects = db
      .prepare('SELECT * FROM redirects ORDER BY id DESC')
      .all();
    res.json({redirects});
  });

  router.post('/redirects', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const parsed = redirectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid redirect rule.'});
      return;
    }
    const fromPath = parsed.data.from_path.startsWith('/')
      ? parsed.data.from_path
      : `/${parsed.data.from_path}`;
    try {
      const info = db
        .prepare(
          'INSERT INTO redirects (from_path, to_path, status_code) VALUES (?, ?, ?)',
        )
        .run(fromPath, parsed.data.to_path, parsed.data.status_code);
      recordAudit(
        db,
        req.user,
        'redirect.create',
        'redirect',
        Number(info.lastInsertRowid),
        `${fromPath} -> ${parsed.data.to_path}`,
      );
      res.status(201).json({
        redirect: db
          .prepare('SELECT * FROM redirects WHERE id = ?')
          .get(Number(info.lastInsertRowid)),
      });
    } catch {
      res.status(409).json({error: 'Redirect for that source path already exists.'});
    }
  });

  router.delete(
    '/redirects/:id',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      db.prepare('DELETE FROM redirects WHERE id = ?').run(id);
      recordAudit(db, req.user, 'redirect.delete', 'redirect', id, 'Deleted redirect');
      res.json({ok: true});
    },
  );

  // --- #7 One-Click Backup Restore (Admin only) ---
  router.post(
    '/backups/:filename/restore',
    requireRoles('admin'),
    async (req: AuthedRequest, res) => {
      const backupsDir = path.join(path.dirname(config.dbPath), 'backups');
      const safeName = path.basename(String(req.params.filename || ''));
      if (!safeName.endsWith('.tar.gz')) {
        res.status(400).json({error: 'Invalid backup filename.'});
        return;
      }
      const archivePath = path.resolve(backupsDir, safeName);
      if (!archivePath.startsWith(path.resolve(backupsDir)) || !fs.existsSync(archivePath)) {
        res.status(404).json({error: 'Backup archive not found.'});
        return;
      }

      const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docscms-restore-'));
      try {
        await execFileAsync('tar', ['-xzf', archivePath, '-C', stageDir]);
        const restoredDocs = path.join(stageDir, path.basename(config.docsDir));
        if (fs.existsSync(restoredDocs)) {
          fs.cpSync(restoredDocs, config.docsDir, {recursive: true, force: true});
        }
        const restoredBranding = path.join(stageDir, 'site-branding.json');
        if (fs.existsSync(restoredBranding)) {
          fs.copyFileSync(
            restoredBranding,
            path.join(config.repoRoot, 'site-branding.json'),
          );
        }
        recordAudit(
          db,
          req.user,
          'backup.restore',
          'backup',
          safeName,
          'Restored docs & branding from snapshot',
        );
        onDocsChanged?.();
        res.json({ok: true, detail: 'Docs and branding restored; Docusaurus rebuild triggered.'});
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Restore failed.',
        });
      } finally {
        fs.rmSync(stageDir, {recursive: true, force: true});
      }
    },
  );

  // --- #9 Related Guides (FTS5) + Public JSON Feed ---
  router.get('/posts/related', (req, res) => {
    const slug = String(req.query.slug || '').trim();
    if (!slug) {
      res.json({related: []});
      return;
    }
    const current = db
      .prepare('SELECT id, title, content_type_id FROM posts WHERE slug = ?')
      .get(slug) as {id: number; title: string; content_type_id: number} | undefined;
    if (!current) {
      res.json({related: []});
      return;
    }

    const keywords = current.title
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 5);

    let related: unknown[] = [];
    if (keywords.length > 0) {
      const ftsQ = keywords.map((w) => `"${w}"`).join(' OR ');
      try {
        related = db
          .prepare(
            `
            SELECT p.id, p.slug, p.title, p.excerpt, ct.name as content_type_name
            FROM posts_fts
            JOIN posts p ON p.id = posts_fts.rowid
            JOIN content_types ct ON ct.id = p.content_type_id
            WHERE posts_fts MATCH ? AND p.id != ? AND p.status = 'published'
            ORDER BY bm25(posts_fts) ASC
            LIMIT 3
          `,
          )
          .all(ftsQ, current.id);
      } catch {
        related = [];
      }
    }

    if (related.length < 3) {
      const fallback = db
        .prepare(
          `
          SELECT p.id, p.slug, p.title, p.excerpt, ct.name as content_type_name
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          WHERE p.id != ? AND p.status = 'published'
          ORDER BY CASE WHEN p.content_type_id = ? THEN 0 ELSE 1 END, p.updated_at DESC
          LIMIT 3
        `,
        )
        .all(current.id, current.content_type_id);
      related = fallback;
    }

    res.json({related});
  });

  router.get('/public/feed.json', (_req, res) => {
    const items = db
      .prepare(
        `
        SELECT p.id, p.slug, p.title, p.excerpt, p.published_at, p.updated_at,
               ct.name as content_type_name
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.status = 'published'
        ORDER BY COALESCE(p.published_at, p.updated_at) DESC
        LIMIT 50
      `,
      )
      .all();
    res.json({
      version: 'https://jsonfeed.org/version/1.1',
      title: 'Docs Hub Feed',
      items,
    });
  });

  // --- #10 Unused Media Detector ---
  router.get('/media/unused', requireRoles('admin', 'moderator'), (_req, res) => {
    const allMedia = db.prepare('SELECT * FROM media ORDER BY created_at DESC').all() as {
      id: number;
      url: string;
      filename: string;
      original_name: string;
      size_bytes: number;
      storage_provider: string;
    }[];
    const allBodies = (
      db.prepare('SELECT body_mdx FROM posts').all() as {body_mdx: string}[]
    )
      .map((r) => r.body_mdx)
      .join('\n');

    let brandingStr = '';
    const brandingPath = path.join(config.repoRoot, 'site-branding.json');
    if (fs.existsSync(brandingPath)) {
      brandingStr = fs.readFileSync(brandingPath, 'utf-8');
    }
    const combined = `${allBodies}\n${brandingStr}`;
    const unused = allMedia.filter(
      (m) => !combined.includes(m.url) && !combined.includes(m.filename),
    );
    res.json({unused, totalMedia: allMedia.length});
  });

  // --- #13 Broken Link & Broken Image Scanner ---
  router.get('/audit/broken-links', requireRoles('admin', 'moderator'), (_req, res) => {
    const posts = db
      .prepare('SELECT id, title, slug, body_mdx FROM posts')
      .all() as {id: number; title: string; slug: string; body_mdx: string}[];

    const validSlugs = new Set<string>();
    for (const p of posts) {
      validSlugs.add(`/docs/${p.slug}`);
      const stripped = p.slug
        .split('/')
        .map((s) => s.replace(/^\d+-/, ''))
        .join('/');
      validSlugs.add(`/docs/${stripped}`);
    }

    const issues: {
      post_id: number;
      post_title: string;
      type: 'broken_image' | 'broken_link';
      target: string;
    }[] = [];

    const imgRegex = /!\[[^\]]*\]\(([^)\s]+)\)/g;
    const linkRegex = /(?<!!)\[[^\]]*\]\((\/docs\/[^)#\s]+)\)/g;

    for (const p of posts) {
      let m: RegExpExecArray | null;
      imgRegex.lastIndex = 0;
      while ((m = imgRegex.exec(p.body_mdx)) !== null) {
        const target = m[1];
        if (target.startsWith('/uploads/')) {
          const rel = target.replace(/^\/uploads\//, '');
          const full = path.resolve(config.uploadsDir, rel);
          if (!full.startsWith(path.resolve(config.uploadsDir)) || !fs.existsSync(full)) {
            issues.push({
              post_id: p.id,
              post_title: p.title,
              type: 'broken_image',
              target,
            });
          }
        }
      }
      linkRegex.lastIndex = 0;
      while ((m = linkRegex.exec(p.body_mdx)) !== null) {
        const target = m[1].replace(/\/$/, '');
        if (!target.startsWith('/docs/category/') && !validSlugs.has(target)) {
          issues.push({
            post_id: p.id,
            post_title: p.title,
            type: 'broken_link',
            target,
          });
        }
      }
    }

    res.json({scannedPosts: posts.length, issues});
  });

  // --- #14 Post Templates CRUD + One-Click Clone ---
  router.get('/templates', requireAuth, (_req, res) => {
    const templates = db
      .prepare('SELECT * FROM post_templates ORDER BY id DESC')
      .all();
    res.json({templates});
  });

  router.post('/templates', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const bodyMdx = String(req.body?.body_mdx || '');
    const frontmatterJson = String(req.body?.frontmatter_json || '{}');
    const contentTypeId = req.body?.content_type_id ? Number(req.body.content_type_id) : null;
    if (!name) {
      res.status(400).json({error: 'Template name is required.'});
      return;
    }
    try {
      const info = db
        .prepare(
          `
          INSERT INTO post_templates (name, description, content_type_id, body_mdx, frontmatter_json, created_by)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        )
        .run(name, description, contentTypeId, bodyMdx, frontmatterJson, req.user!.id);
      res.status(201).json({
        template: db
          .prepare('SELECT * FROM post_templates WHERE id = ?')
          .get(Number(info.lastInsertRowid)),
      });
    } catch {
      res.status(409).json({error: 'Template name already exists.'});
    }
  });

  router.delete('/templates/:id', requireRoles('admin', 'moderator'), (req, res) => {
    db.prepare('DELETE FROM post_templates WHERE id = ?').run(Number(req.params.id));
    res.json({ok: true});
  });

  router.post('/posts/:id/clone', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const orig = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!orig) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    const suffix = crypto.randomBytes(2).toString('hex');
    const newSlug = `${String(orig.slug)}-copy-${suffix}`;
    const newTitle = `${String(orig.title)} (Copy)`;
    const info = db
      .prepare(
        `
        INSERT INTO posts (
          content_type_id, slug, title, excerpt, body_mdx, frontmatter_json,
          status, author_id, comments_enabled
        ) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?)
      `,
      )
      .run(
        orig.content_type_id as number,
        newSlug,
        newTitle,
        String(orig.excerpt || ''),
        String(orig.body_mdx || ''),
        String(orig.frontmatter_json || '{}'),
        req.user!.id,
        Number(orig.comments_enabled ?? 1),
      );
    const createdId = Number(info.lastInsertRowid);
    recordAudit(db, req.user, 'post.clone', 'post', createdId, `Cloned from post #${id}`);
    res.status(201).json({post: db.prepare('SELECT * FROM posts WHERE id = ?').get(createdId)});
  });

  // --- #15 Bulk Post Actions ---
  router.post('/posts/bulk', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];
    const action = String(req.body?.action || '');
    const targetContentTypeId = req.body?.content_type_id
      ? Number(req.body.content_type_id)
      : null;

    if (ids.length === 0) {
      res.status(400).json({error: 'Select at least one post.'});
      return;
    }

    let affected = 0;
    let needsRebuild = false;

    for (const id of ids) {
      const post = db
        .prepare(
          `
          SELECT p.*, ct.directory
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          WHERE p.id = ?
        `,
        )
        .get(id) as unknown as PostSyncRecord | undefined;
      if (!post) continue;

      if (action === 'publish') {
        post.status = 'published';
        const synced = syncPostToDocusaurus(config.docsDir, post);
        db.prepare(
          "UPDATE posts SET status = 'published', file_path = ?, published_at = COALESCE(published_at, datetime('now')), updated_at = datetime('now') WHERE id = ?",
        ).run(synced, id);
        needsRebuild = true;
        affected += 1;
      } else if (action === 'comments_on' || action === 'comments_off') {
        db.prepare(
          "UPDATE posts SET comments_enabled = ?, updated_at = datetime('now') WHERE id = ?",
        ).run(action === 'comments_on' ? 1 : 0, id);
        affected += 1;
      } else if (action === 'move' && targetContentTypeId) {
        db.prepare(
          "UPDATE posts SET content_type_id = ?, updated_at = datetime('now') WHERE id = ?",
        ).run(targetContentTypeId, id);
        affected += 1;
      } else if (action === 'delete') {
        db.prepare('DELETE FROM posts WHERE id = ?').run(id);
        if (post.file_path) {
          removePostFromDocusaurus(config.docsDir, post.file_path);
          needsRebuild = true;
        }
        affected += 1;
      }
    }

    recordAudit(
      db,
      req.user,
      `post.bulk_${action}`,
      'post',
      ids.join(','),
      `Bulk ${action} on ${affected} post(s)`,
    );
    if (needsRebuild) onDocsChanged?.();
    res.json({ok: true, affected});
  });

  // --- #16 Stale Content ("Needs Review") ---
  router.get('/posts/stale', requireAuth, (req, res) => {
    const days = Math.max(1, Number(req.query.days || 180));
    const cutoff = new Date(Date.now() - days * 86400 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    const stale = db
      .prepare(
        `
        SELECT p.id, p.title, p.slug, p.updated_at, ct.name as content_type_name
        FROM posts p
        JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.status = 'published' AND p.updated_at <= ?
        ORDER BY p.updated_at ASC
      `,
      )
      .all(cutoff);
    res.json({days, stale});
  });

  // --- #20 Scoped Read-Only API Keys (Admin only) ---
  router.get('/api-keys', requireRoles('admin'), (_req, res) => {
    const keys = db
      .prepare(
        'SELECT id, name, key_prefix, scopes, last_used_at, created_at FROM api_keys ORDER BY id DESC',
      )
      .all();
    res.json({apiKeys: keys});
  });

  router.post('/api-keys', requireRoles('admin'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    if (!name) {
      res.status(400).json({error: 'API key name is required.'});
      return;
    }
    const rawKey = `sph_${crypto.randomBytes(24).toString('base64url')}`;
    const prefix = rawKey.slice(0, 12);
    const digest = digestApiKey(rawKey);
    const info = db
      .prepare(
        'INSERT INTO api_keys (name, key_prefix, key_digest, scopes, created_by) VALUES (?, ?, ?, ?, ?)',
      )
      .run(name, prefix, digest, 'read', req.user!.id);
    recordAudit(
      db,
      req.user,
      'apikey.create',
      'api_key',
      Number(info.lastInsertRowid),
      `Created read-only API key "${name}"`,
    );
    res.status(201).json({
      id: Number(info.lastInsertRowid),
      name,
      key_prefix: prefix,
      raw_key: rawKey,
    });
  });

  router.delete('/api-keys/:id', requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);
    recordAudit(db, req.user, 'apikey.delete', 'api_key', id, 'Revoked API key');
    res.json({ok: true});
  });

  // --- #4 Reusable Content Snippets / Shortcodes ---
  router.get('/snippets', requireAuth, (_req, res) => {
    const snippets = db
      .prepare('SELECT * FROM snippets ORDER BY name ASC, id DESC')
      .all();
    res.json({snippets});
  });

  router.post('/snippets', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const rawSlug = String(req.body?.slug || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    const description = String(req.body?.description || '').trim().slice(0, 300);
    const contentMdx = String(req.body?.content_mdx || '').trim();
    if (!name || !rawSlug || !contentMdx) {
      res.status(400).json({error: 'Name, slug, and snippet content are required.'});
      return;
    }
    try {
      const info = db
        .prepare(
          'INSERT INTO snippets (slug, name, description, content_mdx) VALUES (?, ?, ?, ?)',
        )
        .run(rawSlug, name, description, contentMdx);
      const snippet = db
        .prepare('SELECT * FROM snippets WHERE id = ?')
        .get(Number(info.lastInsertRowid));
      recordAudit(db, req.user, 'snippet.create', 'snippet', rawSlug, `Created snippet "${name}"`);
      res.status(201).json({snippet});
    } catch {
      res.status(409).json({error: `Snippet slug "${rawSlug}" already exists.`});
    }
  });

  router.put('/snippets/:id', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const description = String(req.body?.description || '').trim().slice(0, 300);
    const contentMdx = String(req.body?.content_mdx || '').trim();
    if (!name || !contentMdx) {
      res.status(400).json({error: 'Name and content are required.'});
      return;
    }
    const result = db
      .prepare(
        "UPDATE snippets SET name = ?, description = ?, content_mdx = ?, updated_at = datetime('now') WHERE id = ?",
      )
      .run(name, description, contentMdx, id);
    if (result.changes === 0) {
      res.status(404).json({error: 'Snippet not found.'});
      return;
    }
    const snippet = db.prepare('SELECT * FROM snippets WHERE id = ?').get(id);
    recordAudit(db, req.user, 'snippet.update', 'snippet', id, `Updated snippet "${name}"`);
    res.json({snippet});
  });

  router.delete('/snippets/:id', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM snippets WHERE id = ?').run(id);
    recordAudit(db, req.user, 'snippet.delete', 'snippet', id, 'Deleted snippet');
    res.json({ok: true});
  });

  // --- #9 Glossary / Technical Term Tooltips ---
  router.get('/public/glossary', (_req, res) => {
    const terms = db
      .prepare('SELECT id, term, definition, category, url FROM glossary_terms ORDER BY term ASC')
      .all();
    res.json({terms});
  });

  router.get('/glossary', requireAuth, (_req, res) => {
    const terms = db
      .prepare('SELECT * FROM glossary_terms ORDER BY term ASC')
      .all();
    res.json({terms});
  });

  router.post('/glossary', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const term = String(req.body?.term || '').trim().slice(0, 80);
    const definition = String(req.body?.definition || '').trim().slice(0, 600);
    const category = String(req.body?.category || 'General').trim().slice(0, 60) || 'General';
    const url = String(req.body?.url || '').trim().slice(0, 240);
    if (!term || !definition) {
      res.status(400).json({error: 'Term and definition are required.'});
      return;
    }
    try {
      const info = db
        .prepare(
          'INSERT INTO glossary_terms (term, definition, category, url) VALUES (?, ?, ?, ?)',
        )
        .run(term, definition, category, url);
      const created = db
        .prepare('SELECT * FROM glossary_terms WHERE id = ?')
        .get(Number(info.lastInsertRowid));
      recordAudit(db, req.user, 'glossary.create', 'glossary', term, `Added glossary term "${term}"`);
      res.status(201).json({term: created});
    } catch {
      res.status(409).json({error: `Glossary term "${term}" already exists.`});
    }
  });

  router.put('/glossary/:id', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const term = String(req.body?.term || '').trim().slice(0, 80);
    const definition = String(req.body?.definition || '').trim().slice(0, 600);
    const category = String(req.body?.category || 'General').trim().slice(0, 60) || 'General';
    const url = String(req.body?.url || '').trim().slice(0, 240);
    if (!term || !definition) {
      res.status(400).json({error: 'Term and definition are required.'});
      return;
    }
    const result = db
      .prepare(
        "UPDATE glossary_terms SET term = ?, definition = ?, category = ?, url = ?, updated_at = datetime('now') WHERE id = ?",
      )
      .run(term, definition, category, url, id);
    if (result.changes === 0) {
      res.status(404).json({error: 'Glossary term not found.'});
      return;
    }
    res.json({term: db.prepare('SELECT * FROM glossary_terms WHERE id = ?').get(id)});
  });

  router.delete('/glossary/:id', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM glossary_terms WHERE id = ?').run(id);
    recordAudit(db, req.user, 'glossary.delete', 'glossary', id, 'Deleted glossary term');
    res.json({ok: true});
  });

  return router;
}

export function buildRssXml(db: DbClient, siteTitle = 'Docs Hub'): string {
  const posts = db
    .prepare(
      `
      SELECT slug, title, excerpt, COALESCE(published_at, updated_at) as pub_date
      FROM posts
      WHERE status = 'published'
      ORDER BY pub_date DESC
      LIMIT 30
    `,
    )
    .all() as {slug: string; title: string; excerpt: string; pub_date: string}[];

  const itemsXml = posts
    .map((p) => {
      const cleanPath = p.slug
        .split('/')
        .map((s) => s.replace(/^\d+-/, ''))
        .join('/');
      return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>/docs/${escapeXml(cleanPath)}</link>
      <guid>/docs/${escapeXml(cleanPath)}</guid>
      <description>${escapeXml(p.excerpt || p.title)}</description>
      <pubDate>${new Date(p.pub_date).toUTCString()}</pubDate>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(siteTitle)}</title>
    <link>/</link>
    <description>Latest published guides from ${escapeXml(siteTitle)}</description>
${itemsXml}
  </channel>
</rss>`;
}
