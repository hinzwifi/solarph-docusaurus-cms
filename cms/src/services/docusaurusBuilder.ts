import {spawn, type ChildProcess} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {DbClient} from '../db/database.js';
import {logEvent} from './logger.js';
import type {AppriseNotifier} from './notifier.js';

export interface BuildStatus {
  building: boolean;
  queued: boolean;
  debouncing: boolean;
  minify: boolean;
  hasPreviousBuild: boolean;
  lastStartedAt: string | null;
  lastSuccessAt: string | null;
  lastDurationMs: number | null;
  lastError: string | null;
  logs: string[];
}

export interface TriggerRebuildOptions {
  immediate?: boolean;
  debounceMs?: number;
  minify?: boolean;
}

export class DocusaurusBuilder {
  private readonly repoRoot: string;
  private readonly fallbackBuildDir: string;
  private readonly slotsRoot: string;
  private readonly slotDirs: [string, string];
  private readonly enabled: boolean;
  private readonly db?: DbClient;
  private readonly notifier?: AppriseNotifier;
  private readonly onBuildSwapped?: () => void;

  private activeBuildDir: string;
  private previousBuildDir: string | null = null;
  private activeChild: ChildProcess | null = null;
  private buildTimer: NodeJS.Timeout | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;
  private pendingMinify: boolean | undefined;
  private buildStartedEpoch = 0;

  private status: BuildStatus = {
    building: false,
    queued: false,
    debouncing: false,
    minify: false,
    hasPreviousBuild: false,
    lastStartedAt: null,
    lastSuccessAt: null,
    lastDurationMs: null,
    lastError: null,
    logs: [],
  };

  constructor(
    repoRoot: string,
    enabled = true,
    opts?: {
      buildDir?: string;
      slotsRoot?: string;
      db?: DbClient;
      notifier?: AppriseNotifier;
      onBuildSwapped?: () => void;
    },
  ) {
    this.repoRoot = repoRoot;
    this.fallbackBuildDir = opts?.buildDir || path.join(repoRoot, 'build');
    this.slotsRoot = opts?.slotsRoot || path.join(repoRoot, 'data', 'builds');
    this.slotDirs = [
      path.join(this.slotsRoot, 'slot-a'),
      path.join(this.slotsRoot, 'slot-b'),
    ];
    this.db = opts?.db;
    this.notifier = opts?.notifier;
    this.onBuildSwapped = opts?.onBuildSwapped;
    this.enabled =
      enabled &&
      fs.existsSync(path.join(repoRoot, 'docusaurus.config.ts')) &&
      fs.existsSync(path.join(repoRoot, 'node_modules', '.bin', 'docusaurus'));

    // Restore last active blue-green slot if present & valid, else default to /app/build
    const savedActive = this.readStringSetting('active_build_dir');
    const savedPrev = this.readStringSetting('previous_build_dir');
    this.activeBuildDir =
      savedActive && fs.existsSync(path.join(savedActive, 'index.html'))
        ? savedActive
        : this.fallbackBuildDir;
    this.previousBuildDir =
      savedPrev &&
      savedPrev !== this.activeBuildDir &&
      fs.existsSync(path.join(savedPrev, 'index.html'))
        ? savedPrev
        : null;

    this.status.hasPreviousBuild = Boolean(
      this.previousBuildDir && fs.existsSync(path.join(this.previousBuildDir, 'index.html')),
    );
    this.status.minify = this.readMinifySetting();
  }

  getActiveBuildDir(): string {
    if (fs.existsSync(path.join(this.activeBuildDir, 'index.html'))) {
      return this.activeBuildDir;
    }
    return this.fallbackBuildDir;
  }

  private readStringSetting(key: string): string | null {
    if (!this.db) return null;
    try {
      const row = this.db
        .prepare('SELECT value_json FROM cms_settings WHERE key = ?')
        .get(key) as {value_json: string} | undefined;
      if (!row?.value_json) return null;
      const parsed = JSON.parse(row.value_json);
      return typeof parsed === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }

  private writeStringSetting(key: string, value: string | null): void {
    if (!this.db) return;
    try {
      this.db
        .prepare(
          `
          INSERT INTO cms_settings (key, value_json, updated_at)
          VALUES (?, ?, datetime('now'))
          ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
        `,
        )
        .run(key, JSON.stringify(value));
    } catch {
      // Ignore persistence errors
    }
  }

  private readMinifySetting(): boolean {
    if (!this.db) return false;
    try {
      const row = this.db
        .prepare("SELECT value_json FROM cms_settings WHERE key = 'build_minify'")
        .get() as {value_json: string} | undefined;
      return row?.value_json === 'true' || row?.value_json === '"true"';
    } catch {
      return false;
    }
  }

  getStatus(): BuildStatus {
    this.status.hasPreviousBuild = Boolean(
      this.previousBuildDir && fs.existsSync(path.join(this.previousBuildDir, 'index.html')),
    );
    this.status.minify = this.readMinifySetting();
    return {...this.status};
  }

  triggerRebuild(options: TriggerRebuildOptions = {}): BuildStatus {
    if (!this.enabled) {
      return this.getStatus();
    }

    if (typeof options.minify === 'boolean') {
      this.pendingMinify = options.minify;
    }

    if (this.status.building) {
      this.status.queued = true;
      return this.getStatus();
    }

    const immediate = options.immediate === true;
    const debounceMs = immediate ? 0 : Math.max(0, options.debounceMs ?? 5000);

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    if (debounceMs === 0) {
      this.status.debouncing = false;
      this.startBuild();
      return this.getStatus();
    }

    this.status.debouncing = true;
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.status.debouncing = false;
      if (!this.status.building) {
        this.startBuild();
      } else {
        this.status.queued = true;
      }
    }, debounceMs);
    this.debounceTimer.unref();
    return this.getStatus();
  }

  private appendLogs(text: string): void {
    const clean = text.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').replace(/\r/g, '\n');
    const lines = clean
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return;
    this.status.logs = [...this.status.logs, ...lines].slice(-150);
  }

  private pickTargetSlot(): string {
    return this.activeBuildDir === this.slotDirs[0] ? this.slotDirs[1] : this.slotDirs[0];
  }

  private activateBuiltSlot(targetSlot: string): void {
    const stagedIndex = path.join(targetSlot, 'index.html');
    if (!fs.existsSync(stagedIndex)) {
      throw new Error('Staged build did not produce index.html; live site preserved.');
    }

    // Instant in-memory blue-green pointer flip (avoids overlayfs EXDEV cross-device rename)
    if (
      this.activeBuildDir !== targetSlot &&
      fs.existsSync(path.join(this.activeBuildDir, 'index.html'))
    ) {
      this.previousBuildDir = this.activeBuildDir;
    }
    this.activeBuildDir = targetSlot;

    this.writeStringSetting('active_build_dir', this.activeBuildDir);
    this.writeStringSetting('previous_build_dir', this.previousBuildDir);

    this.status.hasPreviousBuild = Boolean(
      this.previousBuildDir && fs.existsSync(path.join(this.previousBuildDir, 'index.html')),
    );
    this.onBuildSwapped?.();
  }

  rollbackBuild(): BuildStatus {
    if (this.status.building) {
      throw new Error('Cannot rollback while a build is in progress.');
    }
    if (
      !this.previousBuildDir ||
      !fs.existsSync(path.join(this.previousBuildDir, 'index.html'))
    ) {
      throw new Error('No previous build snapshot available for rollback.');
    }

    const oldActive = this.activeBuildDir;
    this.activeBuildDir = this.previousBuildDir;
    this.previousBuildDir = oldActive;

    this.writeStringSetting('active_build_dir', this.activeBuildDir);
    this.writeStringSetting('previous_build_dir', this.previousBuildDir);

    this.appendLogs(`[${new Date().toISOString()}] Rolled back live site to previous build slot (0ms switch).`);
    logEvent('info', 'docusaurus_build_rollback', {activeBuildDir: this.activeBuildDir});
    this.onBuildSwapped?.();
    return this.getStatus();
  }

  private startBuild(): void {
    const useMinify =
      typeof this.pendingMinify === 'boolean'
        ? this.pendingMinify
        : this.readMinifySetting();
    this.pendingMinify = undefined;

    const targetSlot = this.pickTargetSlot();
    const slotName = path.basename(targetSlot);

    this.status.building = true;
    this.status.queued = false;
    this.status.debouncing = false;
    this.status.minify = useMinify;
    this.status.lastStartedAt = new Date().toISOString();
    this.status.lastError = null;
    this.buildStartedEpoch = Date.now();
    this.status.logs = [
      `[${this.status.lastStartedAt}] Starting zero-downtime blue-green build into ${slotName} (${useMinify ? 'minified' : 'fast --no-minify'})...`,
    ];

    try {
      fs.mkdirSync(this.slotsRoot, {recursive: true});
      if (fs.existsSync(targetSlot)) {
        fs.rmSync(targetSlot, {recursive: true, force: true});
      }
    } catch {
      // Ignore pre-clean error
    }

    const docusaurusBin = path.join(
      this.repoRoot,
      'node_modules',
      '.bin',
      'docusaurus',
    );
    const args = ['build', '--out-dir', targetSlot];
    if (!useMinify) {
      args.push('--no-minify');
    }

    const child = spawn(docusaurusBin, args, {
      cwd: this.repoRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        CI: 'true',
        NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=2048',
      },
    });
    this.activeChild = child;

    // 3-minute safety timeout (5 min when minifying)
    const timeoutMs = useMinify ? 300_000 : 180_000;
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = setTimeout(() => {
      if (this.activeChild === child) {
        const msg = `Docusaurus build timed out after ${Math.round(timeoutMs / 60_000)} minutes; live site preserved.`;
        this.appendLogs(`[TIMEOUT] ${msg}`);
        this.status.lastError = msg;
        child.kill('SIGTERM');
      }
    }, timeoutMs);
    this.buildTimer.unref();

    let outputBuf = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      const s = chunk.toString();
      outputBuf = (outputBuf + s).slice(-2500);
      this.appendLogs(s);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      const s = chunk.toString();
      outputBuf = (outputBuf + s).slice(-2500);
      this.appendLogs(s);
    });

    child.on('error', (err) => {
      if (this.buildTimer) {
        clearTimeout(this.buildTimer);
        this.buildTimer = null;
      }
      this.activeChild = null;
      this.status.building = false;
      this.status.lastError = err.message;
      logEvent('error', 'docusaurus_build_spawn_error', {error: err.message});
    });

    child.on('close', (code) => {
      if (this.buildTimer) {
        clearTimeout(this.buildTimer);
        this.buildTimer = null;
      }
      this.activeChild = null;
      this.status.building = false;
      const durationMs = Date.now() - this.buildStartedEpoch;
      this.status.lastDurationMs = durationMs;

      if (code === 0) {
        try {
          this.activateBuiltSlot(targetSlot);
          this.status.lastSuccessAt = new Date().toISOString();
          this.status.lastError = null;
          this.appendLogs(
            `[${this.status.lastSuccessAt}] Blue-green switch to ${slotName} complete in ${(durationMs / 1000).toFixed(1)}s (0ms downtime).`,
          );
          logEvent('info', 'docusaurus_build_success', {durationMs, minify: useMinify, slot: slotName});
        } catch (swapErr) {
          const msg = swapErr instanceof Error ? swapErr.message : 'Blue-green build switch failed.';
          this.status.lastError = msg;
          this.appendLogs(`[ERROR] ${msg}`);
          logEvent('error', 'docusaurus_build_swap_failed', {error: msg});
        }
      } else {
        const errMsg =
          this.status.lastError ||
          outputBuf.trim().slice(-500) ||
          `Docusaurus build exited with code ${code}`;
        this.status.lastError = errMsg;
        this.appendLogs(`[FAILED] Live site untouched. Exit code: ${code}`);
        logEvent('error', 'docusaurus_build_failed', {code, durationMs});
        // Clean failed target slot
        try {
          if (fs.existsSync(targetSlot)) {
            fs.rmSync(targetSlot, {recursive: true, force: true});
          }
        } catch {
          // ignore
        }
        // #14 Alert admin via Apprise on failed build
        if (this.notifier && !errMsg.includes('cancelled by user')) {
          this.notifier.notifyAsync(
            'security',
            'Docusaurus Build Failed',
            `Staged build failed (live site remains online). Error: ${errMsg.slice(0, 300)}`,
            'warning',
          );
        }
      }

      if (this.status.queued) {
        this.startBuild();
      }
    });
  }

  cancelBuild(): BuildStatus {
    this.status.queued = false;
    this.status.debouncing = false;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.buildTimer) {
      clearTimeout(this.buildTimer);
      this.buildTimer = null;
    }
    if (this.activeChild) {
      this.appendLogs('[CANCELLED] Build cancelled by administrator (live site untouched).');
      this.status.lastError = 'Build cancelled by user.';
      this.activeChild.kill('SIGTERM');
      this.activeChild = null;
      this.status.building = false;
    }
    return this.getStatus();
  }

  stop(): void {
    this.status.queued = false;
    this.status.debouncing = false;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.buildTimer) {
      clearTimeout(this.buildTimer);
      this.buildTimer = null;
    }
    if (this.activeChild) {
      this.activeChild.kill('SIGTERM');
      this.activeChild = null;
      this.status.building = false;
    }
  }
}
