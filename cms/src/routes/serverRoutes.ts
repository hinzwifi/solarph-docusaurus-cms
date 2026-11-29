import {execFile} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {promisify} from 'node:util';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import {Router, type Request} from 'express';
import type {AppConfig, StorageProviderType} from '../config.js';
import type {DbClient} from '../db/database.js';
import {
  getClientIp,
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {recordAudit} from '../services/audit.js';
import {createSession, type AuthUser} from '../services/auth.js';
import {assertSafeExternalUrl, type SecretBox} from '../services/crypto.js';
import {importExistingDocs} from '../services/docusaurusSync.js';
import type {StorageService} from '../services/storage.js';

const execFileAsync = promisify(execFile);

interface ChallengeEntry {
  challenge: string;
  userId?: number;
  expiresAt: number;
}

const webauthnChallenges = new Map<string, ChallengeEntry>();

function pruneChallenges(): void {
  const now = Date.now();
  for (const [k, v] of webauthnChallenges.entries()) {
    if (v.expiresAt <= now) webauthnChallenges.delete(k);
  }
}

function getRpInfo(req: Request): {rpID: string; origin: string} {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'http';
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || req.get('host') || 'localhost:4000';
  const rpID = host.split(':')[0];
  const origin = `${proto}://${host}`;
  return {rpID, origin};
}

function loadJsonSetting<T>(db: DbClient, key: string, fallback: T): T {
  const row = db
    .prepare('SELECT value_json FROM cms_settings WHERE key = ?')
    .get(key) as {value_json: string} | undefined;
  if (!row) return fallback;
  try {
    return {...fallback, ...(JSON.parse(row.value_json) as Partial<T>)};
  } catch {
    return fallback;
  }
}

function saveJsonSetting(db: DbClient, key: string, value: unknown): void {
  db.prepare(
    `
    INSERT INTO cms_settings (key, value_json, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = datetime('now')
  `,
  ).run(key, JSON.stringify(value));
}

export function applySavedStorageConfig(
  db: DbClient,
  storage: StorageService,
  secretBox?: SecretBox,
): void {
  const saved = loadJsonSetting<{
    storageProvider?: StorageProviderType;
    s3?: Partial<AppConfig['s3']>;
    r2?: Partial<AppConfig['r2']>;
  } | null>(db, 'storage_config', null as never);
  if (saved && typeof saved === 'object') {
    const decrypted = {
      ...saved,
      s3: saved.s3
        ? {
            ...saved.s3,
            secretAccessKey: saved.s3.secretAccessKey
              ? secretBox?.decrypt(saved.s3.secretAccessKey) ?? saved.s3.secretAccessKey
              : undefined,
          }
        : undefined,
      r2: saved.r2
        ? {
            ...saved.r2,
            secretAccessKey: saved.r2.secretAccessKey
              ? secretBox?.decrypt(saved.r2.secretAccessKey) ?? saved.r2.secretAccessKey
              : undefined,
          }
        : undefined,
    };
    storage.applyRuntimeOverrides(decrypted);
  }
}

export function createServerRoutes(
  db: DbClient,
  storage: StorageService,
  config: AppConfig,
  onDocsChanged?: () => void,
  secretBox?: SecretBox,
): Router {
  const router = Router();

  // --- #1 In-UI Storage & Self-Hosted S3 Settings + Test Connection ---
  router.get('/storage/config', requireRoles('admin'), (_req, res) => {
    res.json({config: storage.getSafeConfig()});
  });

  router.put('/storage/config', requireRoles('admin'), (req: AuthedRequest, res) => {
    const body = req.body as {
      storageProvider?: StorageProviderType;
      s3?: Partial<AppConfig['s3']>;
      r2?: Partial<AppConfig['r2']>;
    };
    const existing = loadJsonSetting<{
      storageProvider?: StorageProviderType;
      s3?: Partial<AppConfig['s3']>;
      r2?: Partial<AppConfig['r2']>;
    }>(db, 'storage_config', {});

    if (body.s3?.endpoint?.trim()) {
      try {
        assertSafeExternalUrl(body.s3.endpoint, 'S3 Endpoint');
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Invalid S3 endpoint.'});
        return;
      }
    }

    const rawS3Secret =
      body.s3?.secretAccessKey?.trim() ||
      (existing.s3?.secretAccessKey
        ? secretBox?.decrypt(existing.s3.secretAccessKey) ?? existing.s3.secretAccessKey
        : '') ||
      config.s3.secretAccessKey;
    const rawR2Secret =
      body.r2?.secretAccessKey?.trim() ||
      (existing.r2?.secretAccessKey
        ? secretBox?.decrypt(existing.r2.secretAccessKey) ?? existing.r2.secretAccessKey
        : '') ||
      config.r2.secretAccessKey;

    const mergedS3: Partial<AppConfig['s3']> = {
      ...(existing.s3 || {}),
      ...(body.s3 || {}),
      accessKeyId: body.s3?.accessKeyId?.trim() || existing.s3?.accessKeyId || config.s3.accessKeyId,
      secretAccessKey: rawS3Secret,
    };
    const mergedR2: Partial<AppConfig['r2']> = {
      ...(existing.r2 || {}),
      ...(body.r2 || {}),
      accessKeyId: body.r2?.accessKeyId?.trim() || existing.r2?.accessKeyId || config.r2.accessKeyId,
      secretAccessKey: rawR2Secret,
    };

    const nextForDb = {
      storageProvider: body.storageProvider || existing.storageProvider || config.storageProvider,
      s3: {
        ...mergedS3,
        secretAccessKey: secretBox && rawS3Secret ? secretBox.encrypt(rawS3Secret) : rawS3Secret,
      },
      r2: {
        ...mergedR2,
        secretAccessKey: secretBox && rawR2Secret ? secretBox.encrypt(rawR2Secret) : rawR2Secret,
      },
    };
    saveJsonSetting(db, 'storage_config', nextForDb);
    storage.applyRuntimeOverrides({
      storageProvider: nextForDb.storageProvider,
      s3: mergedS3,
      r2: mergedR2,
    });
    recordAudit(
      db,
      req.user,
      'storage.update',
      'settings',
      'storage_config',
      `Updated storage provider (${nextForDb.storageProvider})`,
    );
    res.json({ok: true, config: storage.getSafeConfig()});
  });

  router.post('/storage/test', requireRoles('admin'), async (req, res) => {
    const provider = req.body?.provider === 'r2' ? 'r2' : 's3';
    const result = await storage.testConnection(provider);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // --- #2 Offsite S3 Backup Push ---
  router.post(
    '/backups/:filename/push-s3',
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
      const provider = req.body?.provider === 'r2' ? 'r2' : 's3';
      try {
        const result = await storage.uploadBackupArchive(archivePath, safeName, provider);
        recordAudit(db, req.user, 'backup.push_s3', 'backup', safeName, result.detail);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to upload backup to S3.',
        });
      }
    },
  );

  // --- #4 Git Auto-Commit & Pull Sync for docs/ ---
  interface GitSyncConfig {
    enabled: boolean;
    repoUrl: string;
    branch: string;
    token: string;
    authorName: string;
    authorEmail: string;
    autoPushOnPublish: boolean;
  }

  const defaultGitConfig: GitSyncConfig = {
    enabled: false,
    repoUrl: '',
    branch: 'main',
    token: '',
    authorName: 'Docusaurus CMS',
    authorEmail: 'cms@localhost',
    autoPushOnPublish: false,
  };

  function buildAuthRepoUrl(repoUrl: string, token: string): string {
    if (!token || !repoUrl.startsWith('https://')) return repoUrl;
    return repoUrl.replace('https://', `https://oauth2:${encodeURIComponent(token)}@`);
  }

  router.get('/git/config', requireRoles('admin'), (_req, res) => {
    const cfg = loadJsonSetting<GitSyncConfig>(db, 'git_sync', defaultGitConfig);
    res.json({
      config: {
        ...cfg,
        token: '',
        hasToken: Boolean(cfg.token),
      },
    });
  });

  router.put('/git/config', requireRoles('admin'), (req: AuthedRequest, res) => {
    const existing = loadJsonSetting<GitSyncConfig>(db, 'git_sync', defaultGitConfig);
    const body = req.body as Partial<GitSyncConfig>;
    const repoUrl = String(body.repoUrl ?? existing.repoUrl).trim();
    if (repoUrl) {
      try {
        assertSafeExternalUrl(repoUrl, 'Git Repository URL');
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Invalid Git URL.'});
        return;
      }
    }
    const rawTok = body.token?.trim()
      ? body.token.trim()
      : existing.token
        ? secretBox?.decrypt(existing.token) ?? existing.token
        : '';
    const next: GitSyncConfig = {
      enabled: Boolean(body.enabled ?? existing.enabled),
      repoUrl,
      branch: String(body.branch ?? existing.branch).trim() || 'main',
      token: secretBox && rawTok ? secretBox.encrypt(rawTok) : rawTok,
      authorName: String(body.authorName ?? existing.authorName).trim() || 'Docusaurus CMS',
      authorEmail: String(body.authorEmail ?? existing.authorEmail).trim() || 'cms@localhost',
      autoPushOnPublish: Boolean(body.autoPushOnPublish ?? existing.autoPushOnPublish),
    };
    saveJsonSetting(db, 'git_sync', next);
    recordAudit(db, req.user, 'git.config', 'settings', 'git_sync', 'Updated Git sync settings');
    res.json({ok: true});
  });

  router.post('/git/sync', requireRoles('admin'), async (req: AuthedRequest, res) => {
    const cfg = loadJsonSetting<GitSyncConfig>(db, 'git_sync', defaultGitConfig);
    if (!cfg.repoUrl) {
      res.status(400).json({error: 'Configure a Git Repository URL first.'});
      return;
    }
    const gitDir = config.docsDir;
    const plainTok = secretBox && cfg.token ? secretBox.decrypt(cfg.token) : cfg.token;
    const remoteUrl = buildAuthRepoUrl(cfg.repoUrl, plainTok);
    try {
      if (!fs.existsSync(path.join(gitDir, '.git'))) {
        await execFileAsync('git', ['init', '-b', cfg.branch], {cwd: gitDir});
      }
      await execFileAsync('git', ['config', 'user.name', cfg.authorName], {cwd: gitDir});
      await execFileAsync('git', ['config', 'user.email', cfg.authorEmail], {cwd: gitDir});
      await execFileAsync('git', ['add', '-A'], {cwd: gitDir});
      const statusOut = await execFileAsync('git', ['status', '--porcelain'], {cwd: gitDir});
      if (statusOut.stdout.trim()) {
        await execFileAsync(
          'git',
          ['commit', '-m', `docs: sync from CMS (${new Date().toISOString().slice(0, 16)})`],
          {cwd: gitDir},
        );
      }
      await execFileAsync('git', ['push', remoteUrl, `HEAD:${cfg.branch}`], {cwd: gitDir});
      recordAudit(db, req.user, 'git.push', 'docs', cfg.branch, 'Pushed docs/ to Git remote');
      res.json({ok: true, detail: `Committed and pushed docs/ to ${cfg.branch}.`});
    } catch (err) {
      const safeErr = (err instanceof Error ? err.message : 'Git sync failed.').replace(
        /oauth2:[^@]+@/g,
        'oauth2:***@',
      );
      res.status(400).json({error: safeErr});
    }
  });

  router.post('/git/pull', requireRoles('admin'), async (req: AuthedRequest, res) => {
    const cfg = loadJsonSetting<GitSyncConfig>(db, 'git_sync', defaultGitConfig);
    if (!cfg.repoUrl) {
      res.status(400).json({error: 'Configure a Git Repository URL first.'});
      return;
    }
    const gitDir = config.docsDir;
    const plainTok = secretBox && cfg.token ? secretBox.decrypt(cfg.token) : cfg.token;
    const remoteUrl = buildAuthRepoUrl(cfg.repoUrl, plainTok);
    try {
      if (!fs.existsSync(path.join(gitDir, '.git'))) {
        await execFileAsync('git', ['init', '-b', cfg.branch], {cwd: gitDir});
      }
      await execFileAsync('git', ['pull', '--ff-only', remoteUrl, cfg.branch], {cwd: gitDir});
      const imported = importExistingDocs(db, config.docsDir);
      onDocsChanged?.();
      recordAudit(db, req.user, 'git.pull', 'docs', cfg.branch, `Pulled docs/ (${imported} new)`);
      res.json({ok: true, detail: `Pulled latest docs from ${cfg.branch} (${imported} new imported).`});
    } catch (err) {
      const safeErr = (err instanceof Error ? err.message : 'Git pull failed.').replace(
        /oauth2:[^@]+@/g,
        'oauth2:***@',
      );
      res.status(400).json({error: safeErr});
    }
  });

  // --- #8 AI Writing & SEO Assistant (Ollama / OpenAI-Compatible) ---
  interface AiConfig {
    enabled: boolean;
    provider: 'ollama' | 'openai';
    baseUrl: string;
    model: string;
    apiKey: string;
  }

  const defaultAiConfig: AiConfig = {
    enabled: false,
    provider: 'ollama',
    baseUrl: 'http://ollama:11434',
    model: 'llama3.2',
    apiKey: '',
  };

  router.get('/ai/config', requireAuth, (_req, res) => {
    const cfg = loadJsonSetting<AiConfig>(db, 'ai_config', defaultAiConfig);
    res.json({
      config: {
        enabled: cfg.enabled,
        provider: cfg.provider,
        baseUrl: cfg.baseUrl,
        model: cfg.model,
        hasApiKey: Boolean(cfg.apiKey),
      },
    });
  });

  router.put('/ai/config', requireRoles('admin'), (req: AuthedRequest, res) => {
    const existing = loadJsonSetting<AiConfig>(db, 'ai_config', defaultAiConfig);
    const body = req.body as Partial<AiConfig>;
    const baseUrl = String(body.baseUrl ?? existing.baseUrl).trim().replace(/\/$/, '');
    if (baseUrl) {
      try {
        assertSafeExternalUrl(baseUrl, 'AI Endpoint URL');
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Invalid AI URL.'});
        return;
      }
    }
    const rawKey = body.apiKey?.trim()
      ? body.apiKey.trim()
      : existing.apiKey
        ? secretBox?.decrypt(existing.apiKey) ?? existing.apiKey
        : '';
    const next: AiConfig = {
      enabled: Boolean(body.enabled ?? existing.enabled),
      provider: body.provider === 'openai' ? 'openai' : 'ollama',
      baseUrl,
      model: String(body.model ?? existing.model).trim() || 'llama3.2',
      apiKey: secretBox && rawKey ? secretBox.encrypt(rawKey) : rawKey,
    };
    saveJsonSetting(db, 'ai_config', next);
    recordAudit(db, req.user, 'ai.config', 'settings', 'ai_config', `Updated AI (${next.provider}/${next.model})`);
    res.json({ok: true});
  });

  router.post('/ai/assist', requireAuth, async (req, res) => {
    const cfg = loadJsonSetting<AiConfig>(db, 'ai_config', defaultAiConfig);
    if (!cfg.enabled || !cfg.baseUrl || !cfg.model) {
      res.status(400).json({error: 'AI Assistant is not enabled. Configure Ollama or OpenAI in Settings.'});
      return;
    }
    let safeBaseUrl = '';
    try {
      safeBaseUrl = assertSafeExternalUrl(cfg.baseUrl, 'AI Endpoint URL');
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Blocked AI URL.'});
      return;
    }
    const plainApiKey = secretBox && cfg.apiKey ? secretBox.decrypt(cfg.apiKey) : cfg.apiKey;
    const task = String(req.body?.task || 'excerpt');
    const title = String(req.body?.title || '').slice(0, 200);
    const content = String(req.body?.content || '').slice(0, 8000);

    const promptMap: Record<string, string> = {
      excerpt: `Write a crisp 1-2 sentence SEO meta description (under 160 characters) for a documentation page titled "${title}". Return only the description text.\n\nContent:\n${content}`,
      polish: `Improve clarity, grammar, and flow of the following Markdown documentation while preserving all code blocks, links, and headings. Return only the improved Markdown.\n\n${content}`,
      summarize: `Write a concise bulleted "Key Takeaways" summary (3-5 bullets) in Markdown for the following guide titled "${title}".\n\n${content}`,
      outline: `Create a structured Markdown documentation outline (H2/H3 headings and brief bullet prompts) for a guide titled "${title}".\n\nExisting notes:\n${content}`,
    };
    const prompt = promptMap[task] || promptMap.excerpt;

    try {
      let result = '';
      if (cfg.provider === 'ollama') {
        const resp = await fetch(`${safeBaseUrl}/api/chat`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            model: cfg.model,
            stream: false,
            messages: [{role: 'user', content: prompt}],
          }),
        });
        if (!resp.ok) throw new Error(`Ollama returned HTTP ${resp.status}`);
        const data = (await resp.json()) as {message?: {content?: string}};
        result = data.message?.content?.trim() || '';
      } else {
        const endpoint = safeBaseUrl.endsWith('/chat/completions')
          ? safeBaseUrl
          : `${safeBaseUrl}/chat/completions`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(plainApiKey ? {Authorization: `Bearer ${plainApiKey}`} : {}),
          },
          body: JSON.stringify({
            model: cfg.model,
            messages: [{role: 'user', content: prompt}],
          }),
        });
        if (!resp.ok) throw new Error(`AI endpoint returned HTTP ${resp.status}`);
        const data = (await resp.json()) as {
          choices?: {message?: {content?: string}}[];
        };
        result = data.choices?.[0]?.message?.content?.trim() || '';
      }
      res.json({result});
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI request failed.',
      });
    }
  });

  // --- #9 Passkeys (WebAuthn) Passwordless Login ---
  router.get('/auth/passkeys', requireAuth, (req: AuthedRequest, res) => {
    const passkeys = db
      .prepare('SELECT id, name, credential_id, created_at FROM passkeys WHERE user_id = ? ORDER BY id DESC')
      .all(req.user!.id);
    res.json({passkeys});
  });

  router.delete('/auth/passkeys/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?').run(
      Number(req.params.id),
      req.user!.id,
    );
    res.json({ok: true});
  });

  router.post(
    '/auth/passkeys/register/options',
    requireAuth,
    async (req: AuthedRequest, res) => {
      pruneChallenges();
      const {rpID} = getRpInfo(req);
      const existing = db
        .prepare('SELECT credential_id FROM passkeys WHERE user_id = ?')
        .all(req.user!.id) as {credential_id: string}[];

      const options = await generateRegistrationOptions({
        rpName: 'Docusaurus CMS',
        rpID,
        userName: req.user!.username,
        userDisplayName: req.user!.username,
        attestationType: 'none',
        excludeCredentials: existing.map((c) => ({id: c.credential_id})),
      });

      webauthnChallenges.set(`reg:${req.user!.id}`, {
        challenge: options.challenge,
        userId: req.user!.id,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      res.json({options});
    },
  );

  router.post(
    '/auth/passkeys/register/verify',
    requireAuth,
    async (req: AuthedRequest, res) => {
      const entry = webauthnChallenges.get(`reg:${req.user!.id}`);
      if (!entry || entry.expiresAt <= Date.now()) {
        res.status(400).json({error: 'Passkey registration challenge expired.'});
        return;
      }
      const {rpID, origin} = getRpInfo(req);
      try {
        const verification = await verifyRegistrationResponse({
          response: req.body?.response,
          expectedChallenge: entry.challenge,
          expectedOrigin: origin,
          expectedRPID: rpID,
        });
        if (!verification.verified || !verification.registrationInfo) {
          res.status(400).json({error: 'Passkey verification failed.'});
          return;
        }
        const {credential} = verification.registrationInfo;
        const name = String(req.body?.name || 'Passkey').trim().slice(0, 60) || 'Passkey';
        db.prepare(
          `
          INSERT INTO passkeys (user_id, credential_id, public_key, counter, transports, name)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        ).run(
          req.user!.id,
          credential.id,
          Buffer.from(credential.publicKey).toString('base64url'),
          credential.counter,
          JSON.stringify(credential.transports || []),
          name,
        );
        webauthnChallenges.delete(`reg:${req.user!.id}`);
        recordAudit(db, req.user, 'auth.passkey_add', 'user', req.user!.id, `Added passkey "${name}"`);
        res.status(201).json({ok: true});
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Passkey registration failed.',
        });
      }
    },
  );

  router.post('/auth/passkeys/login/options', async (req, res) => {
    pruneChallenges();
    const {rpID} = getRpInfo(req);
    const identifier = String(req.body?.identifier || '').trim();
    let allowCredentials: {id: string}[] | undefined;

    if (identifier) {
      const user = db
        .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
        .get(identifier, identifier) as {id: number} | undefined;
      if (user) {
        const creds = db
          .prepare('SELECT credential_id FROM passkeys WHERE user_id = ?')
          .all(user.id) as {credential_id: string}[];
        allowCredentials = creds.map((c) => ({id: c.credential_id}));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'preferred',
      ...(allowCredentials && allowCredentials.length > 0 ? {allowCredentials} : {}),
    });

    webauthnChallenges.set(`login:${options.challenge}`, {
      challenge: options.challenge,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    res.json({options});
  });

  router.post('/auth/passkeys/login/verify', async (req, res) => {
    const response = req.body?.response;
    const challengeKey = `login:${String(req.body?.challenge || '')}`;
    const entry = webauthnChallenges.get(challengeKey);
    if (!entry || entry.expiresAt <= Date.now()) {
      res.status(400).json({error: 'Passkey login challenge expired.'});
      return;
    }

    const credId = String(response?.id || '');
    const row = db
      .prepare('SELECT * FROM passkeys WHERE credential_id = ?')
      .get(credId) as
      | {
          id: number;
          user_id: number;
          credential_id: string;
          public_key: string;
          counter: number;
          transports: string;
        }
      | undefined;
    if (!row) {
      res.status(401).json({error: 'Passkey not recognized.'});
      return;
    }

    const user = db
      .prepare('SELECT id, username, email, role, is_active, created_at FROM users WHERE id = ?')
      .get(row.user_id) as AuthUser | undefined;
    if (!user || !user.is_active) {
      res.status(401).json({error: 'Account inactive or not found.'});
      return;
    }

    const {rpID, origin} = getRpInfo(req);
    try {
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: entry.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: row.credential_id,
          publicKey: Buffer.from(row.public_key, 'base64url'),
          counter: row.counter,
        },
      });
      if (!verification.verified) {
        res.status(401).json({error: 'Passkey signature invalid.'});
        return;
      }
      db.prepare('UPDATE passkeys SET counter = ? WHERE id = ?').run(
        verification.authenticationInfo.newCounter,
        row.id,
      );
      webauthnChallenges.delete(challengeKey);

      const session = createSession(db, user.id, config.sessionTtlHours, {
        userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
        ipAddress: getClientIp(req),
      });
      res.cookie('cms_session', session.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.nodeEnv === 'production' && req.protocol === 'https',
        expires: new Date(session.expiresAt),
      });
      res.json({user, token: session.token});
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Passkey authentication failed.',
      });
    }
  });

  return router;
}
