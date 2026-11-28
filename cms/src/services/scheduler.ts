import type {DbClient} from '../db/database.js';
import {
  removePostFromDocusaurus,
  syncPostToDocusaurus,
  type PostSyncRecord,
} from './docusaurusSync.js';

interface ScheduleRow {
  id: number;
  post_id: number;
  action: 'publish' | 'unpublish';
  schedule_type: 'once' | 'recurring';
  run_at: string | null;
  cron_expr: string | null;
  last_run_at: string | null;
  next_run_at: string | null;
  status: string;
}

function matchesCronField(field: string, value: number): boolean {
  if (field === '*') return true;
  for (const part of field.split(',')) {
    if (part.startsWith('*/')) {
      const step = Number(part.slice(2));
      if (step > 0 && value % step === 0) return true;
    } else if (part.includes('-')) {
      const [start, end] = part.split('-').map(Number);
      if (value >= start && value <= end) return true;
    } else if (Number(part) === value) {
      return true;
    }
  }
  return false;
}

export function computeNextCronRun(cronExpr: string, fromDate = new Date()): string | null {
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minF, hourF, domF, monF, dowF] = parts;

  const cursor = new Date(fromDate.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  // Scan up to 31 days ahead in 1-minute increments (bounded loop)
  const maxIterations = 31 * 24 * 60;
  for (let i = 0; i < maxIterations; i++) {
    if (
      matchesCronField(minF, cursor.getMinutes()) &&
      matchesCronField(hourF, cursor.getHours()) &&
      matchesCronField(domF, cursor.getDate()) &&
      matchesCronField(monF, cursor.getMonth() + 1) &&
      matchesCronField(dowF, cursor.getDay())
    ) {
      return cursor.toISOString();
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return null;
}

export class ContentScheduler {
  private readonly db: DbClient;
  private readonly docsDir: string;
  private readonly onDocsChanged?: () => void;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(db: DbClient, docsDir: string, onDocsChanged?: () => void) {
    this.db = db;
    this.docsDir = docsDir;
    this.onDocsChanged = onDocsChanged;
  }

  start(intervalMs = 30000): void {
    if (this.running) return;
    this.running = true;
    const scheduleNext = () => {
      if (!this.running) return;
      this.timer = setTimeout(() => {
        try {
          this.tick();
        } finally {
          scheduleNext();
        }
      }, intervalMs);
      this.timer.unref();
    };
    this.tick();
    scheduleNext();
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  tick(): number {
    const nowIso = new Date().toISOString();
    const due = this.db
      .prepare(
        `
        SELECT * FROM schedules
        WHERE status = 'active'
          AND (
            (schedule_type = 'once' AND run_at IS NOT NULL AND run_at <= ?)
            OR
            (schedule_type = 'recurring' AND next_run_at IS NOT NULL AND next_run_at <= ?)
          )
      `,
      )
      .all(nowIso, nowIso) as unknown as ScheduleRow[];

    let executed = 0;
    for (const job of due) {
      const post = this.db
        .prepare(
          `
          SELECT p.*, ct.directory
          FROM posts p
          JOIN content_types ct ON ct.id = p.content_type_id
          WHERE p.id = ?
        `,
        )
        .get(job.post_id) as PostSyncRecord | undefined;

      if (!post) {
        this.db
          .prepare("UPDATE schedules SET status = 'completed', last_run_at = ? WHERE id = ?")
          .run(nowIso, job.id);
        continue;
      }

      if (job.action === 'publish') {
        post.status = 'published';
        const filePath = syncPostToDocusaurus(this.docsDir, post);
        this.db
          .prepare(
            "UPDATE posts SET status = 'published', file_path = ?, published_at = ?, updated_at = datetime('now') WHERE id = ?",
          )
          .run(filePath, nowIso, post.id);
      } else {
        removePostFromDocusaurus(this.docsDir, post.file_path);
        this.db
          .prepare(
            "UPDATE posts SET status = 'draft', updated_at = datetime('now') WHERE id = ?",
          )
          .run(post.id);
      }

      if (job.schedule_type === 'once') {
        this.db
          .prepare(
            "UPDATE schedules SET status = 'completed', last_run_at = ? WHERE id = ?",
          )
          .run(nowIso, job.id);
      } else {
        const nextRun = job.cron_expr
          ? computeNextCronRun(job.cron_expr, new Date())
          : null;
        this.db
          .prepare(
            'UPDATE schedules SET last_run_at = ?, next_run_at = ? WHERE id = ?',
          )
          .run(nowIso, nextRun, job.id);
      }
      executed += 1;
    }

    if (executed > 0) {
      this.onDocsChanged?.();
    }

    return executed;
  }
}
