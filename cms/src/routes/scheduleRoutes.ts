import {Router} from 'express';
import {z} from 'zod';
import type {DbClient} from '../db/database.js';
import {
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {
  computeNextCronRun,
  type ContentScheduler,
} from '../services/scheduler.js';

const createScheduleSchema = z.object({
  post_id: z.number().int().positive(),
  action: z.enum(['publish', 'unpublish']).default('publish'),
  schedule_type: z.enum(['once', 'recurring']),
  run_at: z.string().optional().nullable(),
  cron_expr: z.string().optional().nullable(),
});

export function createScheduleRoutes(
  db: DbClient,
  scheduler: ContentScheduler,
): Router {
  const router = Router();

  router.get('/schedules/calendar', requireAuth, (req, res) => {
    const monthParam =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toISOString().slice(0, 7);
    const items = db
      .prepare(
        `
        SELECT s.*, p.title as post_title, p.slug as post_slug, p.status as post_status
        FROM schedules s
        JOIN posts p ON p.id = s.post_id
        WHERE substr(COALESCE(s.next_run_at, s.run_at, ''), 1, 7) = ?
        ORDER BY COALESCE(s.next_run_at, s.run_at) ASC
      `,
      )
      .all(monthParam);
    res.json({month: monthParam, events: items});
  });

  router.get('/schedules', requireAuth, (_req, res) => {
    const schedules = db
      .prepare(
        `
        SELECT s.*, p.title as post_title, p.slug as post_slug, p.status as post_status,
               u.username as created_by_username
        FROM schedules s
        JOIN posts p ON p.id = s.post_id
        LEFT JOIN users u ON u.id = s.created_by
        ORDER BY s.created_at DESC
      `,
      )
      .all();
    res.json({schedules});
  });

  router.post(
    '/schedules',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const parsed = createScheduleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid schedule.'});
        return;
      }
      const d = parsed.data;
      const post = db
        .prepare('SELECT id FROM posts WHERE id = ?')
        .get(d.post_id);
      if (!post) {
        res.status(404).json({error: 'Post not found.'});
        return;
      }

      let nextRunAt: string | null = null;
      if (d.schedule_type === 'once') {
        if (!d.run_at || Number.isNaN(Date.parse(d.run_at))) {
          res.status(400).json({error: 'One-off schedule requires a valid ISO run_at date.'});
          return;
        }
        nextRunAt = new Date(d.run_at).toISOString();
      } else {
        if (!d.cron_expr) {
          res.status(400).json({error: 'Recurring schedule requires a 5-field cron_expr.'});
          return;
        }
        nextRunAt = computeNextCronRun(d.cron_expr);
        if (!nextRunAt) {
          res.status(400).json({error: 'Invalid 5-field cron expression (e.g. "0 9 * * 1").'});
          return;
        }
      }

      const info = db
        .prepare(
          `
          INSERT INTO schedules (post_id, action, schedule_type, run_at, cron_expr, next_run_at, status, created_by)
          VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
        `,
        )
        .run(
          d.post_id,
          d.action,
          d.schedule_type,
          d.schedule_type === 'once' ? nextRunAt : null,
          d.schedule_type === 'recurring' ? (d.cron_expr ?? null) : null,
          nextRunAt,
          req.user!.id,
        );

      if (d.action === 'publish') {
        db.prepare(
          "UPDATE posts SET status = 'scheduled', updated_at = datetime('now') WHERE id = ? AND status != 'published'",
        ).run(d.post_id);
      }

      const created = db
        .prepare('SELECT * FROM schedules WHERE id = ?')
        .get(Number(info.lastInsertRowid));
      res.status(201).json({schedule: created});
    },
  );

  router.patch(
    '/schedules/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const id = Number(req.params.id);
      const status = req.body?.status;
      if (!['active', 'paused'].includes(status)) {
        res.status(400).json({error: 'Status must be active or paused.'});
        return;
      }
      const result = db
        .prepare('UPDATE schedules SET status = ? WHERE id = ?')
        .run(status, id);
      if (result.changes === 0) {
        res.status(404).json({error: 'Schedule not found.'});
        return;
      }
      res.json({schedule: db.prepare('SELECT * FROM schedules WHERE id = ?').get(id)});
    },
  );

  router.delete(
    '/schedules/:id',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const id = Number(req.params.id);
      const result = db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({error: 'Schedule not found.'});
        return;
      }
      res.json({ok: true});
    },
  );

  router.post(
    '/schedules/run-now',
    requireRoles('admin', 'moderator'),
    (_req, res) => {
      const executed = scheduler.tick();
      res.json({ok: true, executed});
    },
  );

  return router;
}
