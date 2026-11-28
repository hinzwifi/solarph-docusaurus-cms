import {spawn, type ChildProcess} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface BuildStatus {
  building: boolean;
  queued: boolean;
  lastStartedAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  logs: string[];
}

export class DocusaurusBuilder {
  private readonly repoRoot: string;
  private readonly enabled: boolean;
  private activeChild: ChildProcess | null = null;
  private buildTimer: NodeJS.Timeout | null = null;
  private status: BuildStatus = {
    building: false,
    queued: false,
    lastStartedAt: null,
    lastSuccessAt: null,
    lastError: null,
    logs: [],
  };

  constructor(repoRoot: string, enabled = true) {
    this.repoRoot = repoRoot;
    this.enabled =
      enabled &&
      fs.existsSync(path.join(repoRoot, 'docusaurus.config.ts')) &&
      fs.existsSync(path.join(repoRoot, 'node_modules', '.bin', 'docusaurus'));
  }

  getStatus(): BuildStatus {
    return {...this.status};
  }

  triggerRebuild(): BuildStatus {
    if (!this.enabled) {
      return this.getStatus();
    }
    if (this.status.building) {
      this.status.queued = true;
      return this.getStatus();
    }
    this.startBuild();
    return this.getStatus();
  }

  private appendLogs(text: string): void {
    const clean = text.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').replace(/\r/g, '\n');
    const lines = clean
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return;
    this.status.logs = [...this.status.logs, ...lines].slice(-120);
  }

  private startBuild(): void {
    this.status.building = true;
    this.status.queued = false;
    this.status.lastStartedAt = new Date().toISOString();
    this.status.lastError = null;
    this.status.logs = [`[${new Date().toISOString()}] Starting docusaurus build...`];

    const docusaurusBin = path.join(
      this.repoRoot,
      'node_modules',
      '.bin',
      'docusaurus',
    );
    const child = spawn(docusaurusBin, ['build', '--no-minify'], {
      cwd: this.repoRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        CI: 'true',
        NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=2048',
      },
    });
    this.activeChild = child;

    // 3-minute safety timeout so a build can never hang indefinitely
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = setTimeout(() => {
      if (this.activeChild === child) {
        this.appendLogs('[TIMEOUT] Build exceeded 3 minutes and was terminated.');
        this.status.lastError = 'Docusaurus build timed out after 3 minutes.';
        child.kill('SIGTERM');
      }
    }, 180_000);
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
    });

    child.on('close', (code) => {
      if (this.buildTimer) {
        clearTimeout(this.buildTimer);
        this.buildTimer = null;
      }
      this.activeChild = null;
      this.status.building = false;
      if (code === 0) {
        this.status.lastSuccessAt = new Date().toISOString();
        this.status.lastError = null;
      } else {
        this.status.lastError =
          this.status.lastError ||
          outputBuf.trim() ||
          `Docusaurus build exited with code ${code}`;
      }

      if (this.status.queued) {
        this.startBuild();
      }
    });
  }

  cancelBuild(): BuildStatus {
    this.status.queued = false;
    if (this.buildTimer) {
      clearTimeout(this.buildTimer);
      this.buildTimer = null;
    }
    if (this.activeChild) {
      this.appendLogs('[CANCELLED] Build cancelled by administrator.');
      this.status.lastError = 'Build cancelled by user.';
      this.activeChild.kill('SIGTERM');
      this.activeChild = null;
      this.status.building = false;
    }
    return this.getStatus();
  }

  stop(): void {
    this.status.queued = false;
    if (this.buildTimer) {
      clearTimeout(this.buildTimer);
      this.buildTimer = null;
    }
    if (this.activeChild) {
      this.activeChild.kill('SIGTERM');
      this.activeChild = null;
    }
  }
}
