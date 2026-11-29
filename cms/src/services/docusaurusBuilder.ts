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
  private readonly buildDir: string;
  private readonly stagingDir: string;
  private readonly prevDir: string;
  private readonly enabled: boolean;
  private readonly db?: DbClient;
  private readonly notifier?: AppriseNotifier;
  private readonly onBuildSwapped?: () => void;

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
      db?: DbClient;
      notifier?: AppriseNotifier;
      onBuildSwapped?: () => void;
    },
  ) {
    this.repoRoot = repoRoot;
    this.buildDir = opts?.buildDir || path.join(repoRoot, 'build');
    this.stagingDir = path.join(path.dirname(this.buildDir), 'build-staging');
    this.prevDir = path.join(path.dirname(this.buildDir), 'build-prev');
    this.db = opts?.db;
    this.notifier = opts?.notifier;
    this.onBuildSwapped = opts?.onBuildSwapped;
    this.enabled =
      enabled &&
      fs.existsSync(path.join(repoRoot, 'docusaurus.config.ts')) &&
      fs.existsSync(path.join(repoRoot, 'node_modules', '.bin', 'docusaurus'));
    this.status.hasPreviousBuild = fs.existsSync(path.join(this.prevDir, 'index.html'));
    this.status.minify = this.readMinifySetting();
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
    this.status.hasPreviousBuild = fs.existsSync(path.join(this.prevDir, 'index.html'));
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

  private atomicSwapStagingToLive(): void {
    const stagedIndex = path.join(this.stagingDir, 'index.html');
    if (!fs.existsSync(stagedIndex)) {
      throw new Error('Staged build did not produce index.html; live site preserved.');
    }

    // Remove old backup build-prev before rotating live -> build-prev
    if (fs.existsSync(this.prevDir)) {
      fs.rmSync(this.prevDir, {recursive: true, force: true});
    }

    const hadLive = fs.existsSync(this.buildDir);
    if (hadLive) {
      fs.renameSync(this.buildDir, this.prevDir);
    }

    try {
      fs.renameSync(this.stagingDir, this.buildDir);
    } catch (err) {
      // Restore live build immediately if rename failed
      if (hadLive && fs.existsSync(this.prevDir) && !fs.existsSync(this.buildDir)) {
        fs.renameSync(this.prevDir, this.buildDir);
      }
      throw err;
    }

    this.status.hasPreviousBuild = fs.existsSync(path.join(this.prevDir, 'index.html'));
    this.onBuildSwapped?.();
  }

  rollbackBuild(): BuildStatus {
    if (this.status.building) {
      throw new Error('Cannot rollback while a build is in progress.');
    }
    const prevIndex = path.join(this.prevDir, 'index.html');
    if (!fs.existsSync(prevIndex)) {
      throw new Error('No previous build snapshot available for rollback.');
    }

    const tempDir = path.join(path.dirname(this.buildDir), `build-rollback-${Date.now()}`);
    if (fs.existsSync(this.buildDir)) {
      fs.renameSync(this.buildDir, tempDir);
    }
    try {
      fs.renameSync(this.prevDir, this.buildDir);
      if (fs.existsSync(tempDir)) {
        fs.renameSync(tempDir, this.prevDir);
      }
    } catch (err) {
      if (fs.existsSync(tempDir) && !fs.existsSync(this.buildDir)) {
        fs.renameSync(tempDir, this.buildDir);
      }
      throw err;
    }

    this.appendLogs(`[${new Date().toISOString()}] Rolled back live site to previous build snapshot.`);
    logEvent('info', 'docusaurus_build_rollback', {buildDir: this.buildDir});
    this.onBuildSwapped?.();
    return this.getStatus();
  }

  private startBuild(): void {
    const useMinify =
      typeof this.pendingMinify === 'boolean'
        ? this.pendingMinify
        : this.readMinifySetting();
    this.pendingMinify = undefined;

    this.status.building = true;
    this.status.queued = false;
    this.status.debouncing = false;
    this.status.minify = useMinify;
    this.status.lastStartedAt = new Date().toISOString();
    this.status.lastError = null;
    this.buildStartedEpoch = Date.now();
    this.status.logs = [
      `[${this.status.lastStartedAt}] Starting zero-downtime staged build (${useMinify ? 'minified' : 'fast --no-minify'})...`,
    ];

    // Clean any leftover staging directory before building
    try {
      if (fs.existsSync(this.stagingDir)) {
        fs.rmSync(this.stagingDir, {recursive: true, force: true});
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
    const args = ['build', '--out-dir', this.stagingDir];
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
          this.atomicSwapStagingToLive();
          this.status.lastSuccessAt = new Date().toISOString();
          this.status.lastError = null;
          this.appendLogs(
            `[${this.status.lastSuccessAt}] Atomic swap complete in ${(durationMs / 1000).toFixed(1)}s (0ms downtime).`,
          );
          logEvent('info', 'docusaurus_build_success', {durationMs, minify: useMinify});
        } catch (swapErr) {
          const msg = swapErr instanceof Error ? swapErr.message : 'Atomic build swap failed.';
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
        // Clean failed staging dir
        try {
          if (fs.existsSync(this.stagingDir)) {
            fs.rmSync(this.stagingDir, {recursive: true, force: true});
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
