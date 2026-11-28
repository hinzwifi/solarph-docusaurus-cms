import {spawn, type ChildProcess} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface BuildStatus {
  building: boolean;
  queued: boolean;
  lastStartedAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
}

export class DocusaurusBuilder {
  private readonly repoRoot: string;
  private readonly enabled: boolean;
  private activeChild: ChildProcess | null = null;
  private status: BuildStatus = {
    building: false,
    queued: false,
    lastStartedAt: null,
    lastSuccessAt: null,
    lastError: null,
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

  private startBuild(): void {
    this.status.building = true;
    this.status.queued = false;
    this.status.lastStartedAt = new Date().toISOString();
    this.status.lastError = null;

    const docusaurusBin = path.join(
      this.repoRoot,
      'node_modules',
      '.bin',
      'docusaurus',
    );
    const child = spawn(docusaurusBin, ['build'], {
      cwd: this.repoRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {...process.env},
    });
    this.activeChild = child;

    let outputBuf = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      outputBuf = (outputBuf + chunk.toString()).slice(-2500);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      outputBuf = (outputBuf + chunk.toString()).slice(-2500);
    });

    child.on('error', (err) => {
      this.activeChild = null;
      this.status.building = false;
      this.status.lastError = err.message;
    });

    child.on('close', (code) => {
      this.activeChild = null;
      this.status.building = false;
      if (code === 0) {
        this.status.lastSuccessAt = new Date().toISOString();
        this.status.lastError = null;
      } else {
        this.status.lastError =
          outputBuf.trim() || `Docusaurus build exited with code ${code}`;
      }

      if (this.status.queued) {
        this.startBuild();
      }
    });
  }

  stop(): void {
    this.status.queued = false;
    if (this.activeChild) {
      this.activeChild.kill('SIGTERM');
      this.activeChild = null;
    }
  }
}
