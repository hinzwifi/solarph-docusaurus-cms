import {Router} from 'express';
import multer from 'multer';
import {z} from 'zod';
import type {DbClient} from '../db/database.js';
import {
  createAuthRateLimiter,
  getClientIp,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {recordAudit} from '../services/audit.js';
import {assertSafeExternalUrl} from '../services/crypto.js';
import type {AppriseNotifier} from '../services/notifier.js';
import type {StorageService} from '../services/storage.js';
import {
  extractPeriodFromText,
  extractRateFromOcrText,
  pollWatcher,
  recordWatcherHistoryPoint,
  runOcrOnImageBuffer,
  type WatcherRow,
} from '../services/watcherService.js';

const ocrUpload = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 6 * 1024 * 1024, files: 1},
});

const watcherSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/i),
  name: z.string().trim().min(1).max(120),
  group_slug: z.string().trim().min(1).max(60).default('default'),
  source_url: z.string().trim().max(500).default(''),
  display_url: z.string().trim().max(500).default(''),
  extractor_type: z
    .enum(['json_path', 'html_regex', 'html_image_ocr', 'manual'])
    .default('manual'),
  value_selector: z.string().max(300).default(''),
  fallback_selector: z.string().max(300).default(''),
  period_selector: z.string().max(300).default(''),
  prefix: z.string().max(16).default(''),
  suffix: z.string().max(24).default(''),
  decimals: z.number().int().min(0).max(6).default(4),
  min_value: z.number().nullable().optional(),
  max_value: z.number().nullable().optional(),
  require_review: z.boolean().default(false),
  poll_interval_hours: z.number().int().min(1).max(720).default(24),
  status: z.enum(['active', 'needs_attention', 'paused']).default('active'),
});

export function createWatcherRoutes(
  db: DbClient,
  storage: StorageService,
  notifier?: AppriseNotifier,
): Router {
  const router = Router();
  const publicReqLimiter = createAuthRateLimiter(5, 15 * 60 * 1000);

  // --- Public Read-Only Watchers + History (Cached in SQLite, Zero Outbound Fetches) ---
  router.get('/public/watchers', (req, res) => {
    const group = typeof req.query.group === 'string' ? req.query.group.trim() : '';
    const slug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';

    let watchers: WatcherRow[];
    if (slug) {
      watchers = db
        .prepare("SELECT * FROM watchers WHERE slug = ? AND status != 'paused'")
        .all(slug) as unknown as WatcherRow[];
    } else if (group) {
      watchers = db
        .prepare(
          "SELECT * FROM watchers WHERE group_slug = ? AND status != 'paused' ORDER BY name ASC",
        )
        .all(group) as unknown as WatcherRow[];
    } else {
      watchers = db
        .prepare("SELECT * FROM watchers WHERE status != 'paused' ORDER BY name ASC")
        .all() as unknown as WatcherRow[];
    }

    const getHist = db.prepare(
      `
      SELECT id, period_label, numeric_value, proof_url, notes, recorded_at
      FROM watcher_history
      WHERE watcher_id = ?
      ORDER BY period_label ASC
    `,
    );

    const enriched = watchers.map((w) => {
      const history = getHist.all(w.id) as {
        id: number;
        period_label: string;
        numeric_value: number;
        proof_url: string;
        notes: string;
        recorded_at: string;
      }[];
      const vals = history.map((h) => h.numeric_value);
      const avg =
        vals.length > 0
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10000) / 10000
          : null;
      const min = vals.length > 0 ? Math.min(...vals) : null;
      const max = vals.length > 0 ? Math.max(...vals) : null;
      const delta =
        w.current_value !== null && w.previous_value !== null
          ? Math.round((w.current_value - w.previous_value) * 10000) / 10000
          : null;

      return {
        id: w.id,
        slug: w.slug,
        name: w.name,
        group_slug: w.group_slug,
        display_url: w.display_url || w.source_url,
        prefix: w.prefix,
        suffix: w.suffix,
        decimals: w.decimals,
        current_value: w.current_value,
        previous_value: w.previous_value,
        delta,
        current_period: w.current_period,
        last_checked_at: w.last_checked_at,
        stats: {avg, min, max, count: history.length},
        history,
      };
    });

    res.json({watchers: enriched});
  });

  // --- Public Community "Request a Provider" Form (Rate-Limited) ---
  router.post('/public/watchers/request', publicReqLimiter, (req, res) => {
    const providerName = String(req.body?.provider_name || '').trim().slice(0, 120);
    const websiteUrl = String(req.body?.website_url || '').trim().slice(0, 400);
    const notes = String(req.body?.notes || '').trim().slice(0, 500);

    if (!providerName) {
      res.status(400).json({error: 'Provider name is required.'});
      return;
    }
    if (websiteUrl) {
      try {
        assertSafeExternalUrl(websiteUrl, 'Website URL');
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid website URL.',
        });
        return;
      }
    }

    const ip = getClientIp(req);
    const info = db
      .prepare(
        `
        INSERT INTO watcher_requests (provider_name, website_url, notes, requester_ip)
        VALUES (?, ?, ?, ?)
      `,
      )
      .run(providerName, websiteUrl, notes, ip);

    notifier?.notifyAsync(
      'submission',
      'New Live Watcher / Provider Request',
      `Reader requested "${providerName}" (${websiteUrl || 'no URL'}): ${notes || 'No notes'}`,
      'info',
    );
    res.status(201).json({ok: true, id: Number(info.lastInsertRowid)});
  });

  // --- Admin / Moderator Watchers CRUD ---
  router.get('/watchers', requireRoles('admin', 'moderator'), (_req, res) => {
    const watchers = db
      .prepare(
        `
        SELECT w.*,
          (SELECT COUNT(*) FROM watcher_history h WHERE h.watcher_id = w.id) as history_count,
          (SELECT COUNT(*) FROM watcher_reviews r WHERE r.watcher_id = w.id AND r.status = 'pending') as pending_reviews
        FROM watchers w
        ORDER BY w.group_slug ASC, w.name ASC
      `,
      )
      .all();
    res.json({watchers});
  });

  router.post('/watchers', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const parsed = watcherSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid watcher.'});
      return;
    }
    const d = parsed.data;
    if (d.source_url) {
      try {
        assertSafeExternalUrl(d.source_url, 'Source URL');
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Invalid Source URL.'});
        return;
      }
    }
    try {
      const info = db
        .prepare(
          `
          INSERT INTO watchers (
            slug, name, group_slug, source_url, display_url, extractor_type,
            value_selector, fallback_selector, period_selector, prefix, suffix,
            decimals, min_value, max_value, require_review, poll_interval_hours, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        )
        .run(
          d.slug.toLowerCase(),
          d.name,
          d.group_slug.toLowerCase(),
          d.source_url,
          d.display_url,
          d.extractor_type,
          d.value_selector,
          d.fallback_selector,
          d.period_selector,
          d.prefix,
          d.suffix,
          d.decimals,
          d.min_value ?? null,
          d.max_value ?? null,
          d.require_review ? 1 : 0,
          d.poll_interval_hours,
          d.status,
        );
      const created = db
        .prepare('SELECT * FROM watchers WHERE id = ?')
        .get(Number(info.lastInsertRowid));
      recordAudit(db, req.user, 'watcher.create', 'watcher', Number(info.lastInsertRowid), d.name);
      res.status(201).json({watcher: created});
    } catch {
      res.status(409).json({error: 'A watcher with that slug already exists.'});
    }
  });

  router.put('/watchers/:id', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const parsed = watcherSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid watcher update.'});
      return;
    }
    const existing = db.prepare('SELECT * FROM watchers WHERE id = ?').get(id) as
      | WatcherRow
      | undefined;
    if (!existing) {
      res.status(404).json({error: 'Watcher not found.'});
      return;
    }
    const d = parsed.data;
    const nextUrl = d.source_url !== undefined ? d.source_url : existing.source_url;
    if (nextUrl) {
      try {
        assertSafeExternalUrl(nextUrl, 'Source URL');
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Invalid Source URL.'});
        return;
      }
    }
    db.prepare(
      `
      UPDATE watchers
      SET slug = ?, name = ?, group_slug = ?, source_url = ?, display_url = ?,
          extractor_type = ?, value_selector = ?, fallback_selector = ?, period_selector = ?,
          prefix = ?, suffix = ?, decimals = ?, min_value = ?, max_value = ?,
          require_review = ?, poll_interval_hours = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `,
    ).run(
      (d.slug ?? existing.slug).toLowerCase(),
      d.name ?? existing.name,
      (d.group_slug ?? existing.group_slug).toLowerCase(),
      nextUrl,
      d.display_url ?? existing.display_url,
      d.extractor_type ?? existing.extractor_type,
      d.value_selector ?? existing.value_selector,
      d.fallback_selector ?? existing.fallback_selector,
      d.period_selector ?? existing.period_selector,
      d.prefix ?? existing.prefix,
      d.suffix ?? existing.suffix,
      d.decimals ?? existing.decimals,
      d.min_value !== undefined ? d.min_value : existing.min_value,
      d.max_value !== undefined ? d.max_value : existing.max_value,
      d.require_review !== undefined ? (d.require_review ? 1 : 0) : existing.require_review,
      d.poll_interval_hours ?? existing.poll_interval_hours,
      d.status ?? existing.status,
      id,
    );
    res.json({watcher: db.prepare('SELECT * FROM watchers WHERE id = ?').get(id)});
  });

  router.delete('/watchers/:id', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM watchers WHERE id = ?').run(id);
    recordAudit(db, req.user, 'watcher.delete', 'watcher', id, 'Deleted watcher');
    res.json({ok: true});
  });

  // --- Trigger Manual Poll Now ---
  router.post('/watchers/:id/poll', requireRoles('admin', 'moderator'), async (req, res) => {
    const id = Number(req.params.id);
    const watcher = db.prepare('SELECT * FROM watchers WHERE id = ?').get(id) as
      | WatcherRow
      | undefined;
    if (!watcher) {
      res.status(404).json({error: 'Watcher not found.'});
      return;
    }
    const result = await pollWatcher(db, watcher, notifier, true);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // --- Per-Watcher History Management ---
  router.get('/watchers/:id/history', requireRoles('admin', 'moderator'), (req, res) => {
    const id = Number(req.params.id);
    const history = db
      .prepare(
        'SELECT * FROM watcher_history WHERE watcher_id = ? ORDER BY period_label DESC',
      )
      .all(id);
    res.json({history});
  });

  router.post('/watchers/:id/history', requireRoles('admin', 'moderator'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const periodLabel = String(req.body?.period_label || '').trim().slice(0, 32);
    const numericValue = Number(req.body?.numeric_value);
    const proofUrl = String(req.body?.proof_url || '').trim().slice(0, 500);
    const notes = String(req.body?.notes || '').trim().slice(0, 300);

    if (!periodLabel || !Number.isFinite(numericValue)) {
      res.status(400).json({error: 'Valid period_label and numeric_value are required.'});
      return;
    }
    recordWatcherHistoryPoint(db, id, periodLabel, numericValue, proofUrl, notes);
    recordAudit(
      db,
      req.user,
      'watcher.history_add',
      'watcher',
      id,
      `Logged ${periodLabel}: ${numericValue}`,
    );
    res.status(201).json({ok: true});
  });

  router.delete(
    '/watchers/:id/history/:histId',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      db.prepare('DELETE FROM watcher_history WHERE id = ? AND watcher_id = ?').run(
        Number(req.params.histId),
        Number(req.params.id),
      );
      res.json({ok: true});
    },
  );

  // --- Upload Poster Image + Run Lightweight OCR for Double-Check ---
  router.post(
    '/watchers/ocr-upload',
    requireRoles('admin', 'moderator'),
    ocrUpload.single('file'),
    async (req, res) => {
      const file = req.file;
      if (!file || !file.mimetype.startsWith('image/')) {
        res.status(400).json({error: 'Upload an image file (PNG/JPG/WebP).'});
        return;
      }
      try {
        const stored = await storage.upload(file.buffer, file.originalname, file.mimetype);
        const ocr = await runOcrOnImageBuffer(file.buffer);
        const suggestedValue = ocr.text ? extractRateFromOcrText(ocr.text) : null;
        const suggestedPeriod = extractPeriodFromText(ocr.text);
        res.json({
          imageUrl: stored.url,
          rawText: ocr.text,
          ocrError: ocr.error || '',
          suggestedValue,
          suggestedPeriod,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'OCR upload failed.',
        });
      }
    },
  );

  // --- Double-Check Queue (Pending Reviews) ---
  router.get('/watcher-reviews', requireRoles('admin', 'moderator'), (_req, res) => {
    const reviews = db
      .prepare(
        `
        SELECT r.*, w.name as watcher_name, w.slug as watcher_slug, w.prefix, w.suffix
        FROM watcher_reviews r
        JOIN watchers w ON w.id = r.watcher_id
        WHERE r.status = 'pending'
        ORDER BY r.id DESC
      `,
      )
      .all();
    res.json({reviews});
  });

  router.post(
    '/watcher-reviews/:id/approve',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const rev = db.prepare('SELECT * FROM watcher_reviews WHERE id = ?').get(id) as
        | {
            id: number;
            watcher_id: number;
            candidate_value: number | null;
            candidate_period: string;
            asset_url: string;
          }
        | undefined;
      if (!rev) {
        res.status(404).json({error: 'Review item not found.'});
        return;
      }
      const value = Number(req.body?.numeric_value ?? rev.candidate_value);
      const period = String(req.body?.period_label ?? rev.candidate_period).trim();
      const notes = String(req.body?.notes || '').trim();
      if (!period || !Number.isFinite(value)) {
        res.status(400).json({error: 'Provide a valid rate value and billing period.'});
        return;
      }
      recordWatcherHistoryPoint(db, rev.watcher_id, period, value, rev.asset_url, notes);
      db.prepare("UPDATE watcher_reviews SET status = 'approved' WHERE id = ?").run(id);
      recordAudit(
        db,
        req.user,
        'watcher.review_approve',
        'watcher',
        rev.watcher_id,
        `Approved ${period}: ${value}`,
      );
      res.json({ok: true});
    },
  );

  router.post(
    '/watcher-reviews/:id/dismiss',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      db.prepare("UPDATE watcher_reviews SET status = 'dismissed' WHERE id = ?").run(
        Number(req.params.id),
      );
      res.json({ok: true});
    },
  );

  // --- Community Requests Queue ---
  router.get('/watcher-requests', requireRoles('admin', 'moderator'), (_req, res) => {
    const requests = db
      .prepare('SELECT * FROM watcher_requests ORDER BY id DESC LIMIT 100')
      .all();
    res.json({requests});
  });

  router.patch(
    '/watcher-requests/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const status = req.body?.status;
      if (!['pending', 'added', 'dismissed'].includes(status)) {
        res.status(400).json({error: 'Invalid request status.'});
        return;
      }
      db.prepare('UPDATE watcher_requests SET status = ? WHERE id = ?').run(
        status,
        Number(req.params.id),
      );
      res.json({ok: true});
    },
  );

  router.delete(
    '/watcher-requests/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      db.prepare('DELETE FROM watcher_requests WHERE id = ?').run(Number(req.params.id));
      res.json({ok: true});
    },
  );

  return router;
}
