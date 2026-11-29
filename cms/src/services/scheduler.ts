import {execFile} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {DbClient} from '../db/database.js';
import {
  removePostFromDocusaurus,
  syncPostToDocusaurus,
  type PostSyncRecord,
} from './docusaurusSync.js';
import type {StorageService} from './storage.js';
import type {AppriseNotifier} from './notifier.js';
import {pollDueWatchers} from './watcherService.js';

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
  private readonly dbPath?: string;
  private readonly repoRoot?: string;
  private readonly storage?: StorageService;
  private readonly notifier?: AppriseNotifier;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private lastBackupDay = '';

  constructor(
    db: DbClient,
    docsDir: string,
    onDocsChanged?: () => void,
    dbPath?: string,
    repoRoot?: string,
    storage?: StorageService,
    notifier?: AppriseNotifier,
  ) {
    this.db = db;
    this.docsDir = docsDir;
    this.onDocsChanged = onDocsChanged;
    this.dbPath = dbPath;
    this.repoRoot = repoRoot;
    this.storage = storage;
    this.notifier = notifier;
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

    this.maybeRunDailyBackup();
    void pollDueWatchers(this.db, this.notifier).catch(() => {});

    return executed;
  }

  private maybeRunDailyBackup(): void {
    if (!this.dbPath || !this.repoRoot || this.dbPath === ':memory:') return;
    const today = new Date().toISOString().slice(0, 10);
    if (this.lastBackupDay === today) return;

    const setting = this.db
      .prepare("SELECT value_json FROM cms_settings WHERE key = 'auto_backup_enabled'")
      .get() as {value_json: string} | undefined;
    if (setting?.value_json !== 'true' && setting?.value_json !== '"true"') return;

    const backupsDir = path.join(path.dirname(this.dbPath), 'backups');
    const filename = `auto-backup-${today}.tar.gz`;
    const archivePath = path.join(backupsDir, filename);
    this.lastBackupDay = today;

    if (fs.existsSync(archivePath)) return;
    fs.mkdirSync(backupsDir, {recursive: true});

    // #9 Safe online SQLite snapshot via VACUUM INTO (prevents WAL corruption)
    const snapshotDbPath = path.join(backupsDir, `.snapshot-${today}.db`);
    try {
      if (fs.existsSync(snapshotDbPath)) fs.unlinkSync(snapshotDbPath);
      const escapedSnap = snapshotDbPath.replace(/'/g, "''");
      this.db.exec(`VACUUM INTO '${escapedSnap}'`);
    } catch {
      // Fallback to checkpoint + live DB file if VACUUM INTO fails
      this.db.checkpoint();
    }

    const dbSourceDir = fs.existsSync(snapshotDbPath) ? backupsDir : path.dirname(this.dbPath);
    const dbSourceFile = fs.existsSync(snapshotDbPath)
      ? path.basename(snapshotDbPath)
      : path.basename(this.dbPath);

    const args = ['-czf', archivePath, '-C', dbSourceDir, dbSourceFile];
    if (fs.existsSync(this.docsDir)) {
      args.push('-C', path.dirname(this.docsDir), path.basename(this.docsDir));
    }
    const brandingPath = path.join(this.repoRoot, 'site-branding.json');
    if (fs.existsSync(brandingPath)) {
      args.push('-C', this.repoRoot, 'site-branding.json');
    }

    execFile('tar', args, (err) => {
      try {
        if (fs.existsSync(snapshotDbPath)) fs.unlinkSync(snapshotDbPath);
      } catch {
        // ignore temp cleanup error
      }
      if (err) return;
      // #6 Periodic SQLite WAL optimize/checkpoint
      this.db.checkpoint();

      // #2 Optional Offsite S3/R2 Backup Sync
      const s3Setting = this.db
        .prepare("SELECT value_json FROM cms_settings WHERE key = 'auto_backup_s3'")
        .get() as {value_json: string} | undefined;
      if (
        this.storage &&
        (s3Setting?.value_json === 'true' || s3Setting?.value_json === '"true"')
      ) {
        void this.storage.uploadBackupArchive(archivePath, filename).catch(() => {});
      }
      // #9 Retention policy: keep 7 daily + 4 weekly (Sundays)
      try {
        const autoFiles = fs
          .readdirSync(backupsDir)
          .filter((f) => f.startsWith('auto-backup-') && f.endsWith('.tar.gz'))
          .sort()
          .reverse();
        const keep = new Set<string>(autoFiles.slice(0, 7));
        let weeklyKept = 0;
        for (const f of autoFiles.slice(7)) {
          const m = f.match(/auto-backup-(\d{4}-\d{2}-\d{2})\.tar\.gz$/);
          if (m && weeklyKept < 4) {
            const d = new Date(`${m[1]}T00:00:00Z`);
            if (d.getUTCDay() === 0) {
              keep.add(f);
              weeklyKept += 1;
            }
          }
        }
        for (const f of autoFiles) {
          if (!keep.has(f)) {
            fs.unlinkSync(path.join(backupsDir, f));
          }
        }
      } catch {
        // Ignore prune errors
      }
    });
  }
}
