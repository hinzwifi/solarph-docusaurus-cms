import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import {loadConfig, type AppConfig} from './config.js';
import {initDatabase, type DbClient} from './db/database.js';
import {
  attachAuth,
  csrfOriginCheck,
  requireAuth,
  requireRoles,
  securityHeaders,
} from './middleware/security.js';
import {SecretBox} from './services/crypto.js';
import {createAuthRoutes} from './routes/authRoutes.js';
import {createContentRoutes} from './routes/contentRoutes.js';
import {buildRssXml, createExtraRoutes} from './routes/extraRoutes.js';
import {createMediaRoutes} from './routes/mediaRoutes.js';
import {createOpsRoutes} from './routes/opsRoutes.js';
import {createScheduleRoutes} from './routes/scheduleRoutes.js';
import {applySavedStorageConfig, createServerRoutes} from './routes/serverRoutes.js';
import {createWatcherRoutes} from './routes/watcherRoutes.js';
import {purgeExpiredSessions} from './services/auth.js';
import {DocusaurusBuilder} from './services/docusaurusBuilder.js';
import {importExistingDocs} from './services/docusaurusSync.js';
import {AppriseNotifier} from './services/notifier.js';
import {ContentScheduler} from './services/scheduler.js';
import {StorageService} from './services/storage.js';

export interface CmsAppInstance {
  app: express.Express;
  db: DbClient;
  scheduler: ContentScheduler;
  builder: DocusaurusBuilder;
  config: AppConfig;
  close: () => void;
}

export function createCmsApp(customConfig?: Partial<AppConfig>): CmsAppInstance {
  const config: AppConfig = {...loadConfig(), ...customConfig};
  const db = initDatabase(config.dbPath);
  const secretBox = new SecretBox(config.dbPath);
  const storage = new StorageService(config);
  applySavedStorageConfig(db, storage, secretBox);
  const notifier = new AppriseNotifier(db, secretBox);
  const builder = new DocusaurusBuilder(
    config.repoRoot,
    config.nodeEnv !== 'test',
  );
  const triggerDocsRebuild = () => {
    builder.triggerRebuild();
  };
  const scheduler = new ContentScheduler(
    db,
    config.docsDir,
    triggerDocsRebuild,
    config.dbPath,
    config.repoRoot,
    storage,
    notifier,
  );

  // Import existing Docusaurus markdown/MDX files into SQLite on startup
  importExistingDocs(db, config.docsDir);
  purgeExpiredSessions(db);
  scheduler.start(30000);

  const app = express();
  app.disable('x-powered-by');
  // #10 Reverse Proxy (cloudflared / Nginx Proxy Manager / Caddy / Traefik)
  app.set('trust proxy', config.trustProxy);
  app.use(securityHeaders);
  app.use((req, res, next) => {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = forwardedProto || req.protocol || 'http';
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    const sameOrigin = host ? `${proto}://${host}` : '';
    cors({
      origin(origin, callback) {
        if (
          !origin ||
          origin === sameOrigin ||
          config.allowedOrigins.includes(origin) ||
          config.allowedOrigins.includes('*')
        ) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    })(req, res, next);
  });
  app.use(cookieParser());
  app.use(express.json({limit: '2mb'}));
  app.use(csrfOriginCheck(config.allowedOrigins));
  app.use(attachAuth(db));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      storage: storage.getActiveProvider(),
      timestamp: new Date().toISOString(),
    });
  });

  // Docusaurus live rebuild status & manual trigger
  app.get('/api/docusaurus/status', requireAuth, (_req, res) => {
    res.json(builder.getStatus());
  });
  app.post(
    '/api/docusaurus/rebuild',
    requireRoles('admin', 'moderator'),
    (_req, res) => {
      res.status(202).json(builder.triggerRebuild());
    },
  );
  app.post(
    '/api/docusaurus/cancel',
    requireRoles('admin', 'moderator'),
    (_req, res) => {
      res.json(builder.cancelBuild());
    },
  );

  // API Routes
  app.use('/api', createAuthRoutes(db, config, notifier));
  app.use('/api', createContentRoutes(db, config, triggerDocsRebuild, notifier));
  app.use('/api', createMediaRoutes(db, storage));
  app.use('/api', createScheduleRoutes(db, scheduler));
  app.use('/api', createOpsRoutes(db, storage, config, notifier, triggerDocsRebuild, secretBox));
  app.use('/api', createExtraRoutes(db, config, notifier, triggerDocsRebuild));
  app.use('/api', createServerRoutes(db, storage, config, triggerDocsRebuild, secretBox));
  app.use('/api', createWatcherRoutes(db, storage, notifier));

  // Public RSS Feed (#9)
  app.get('/rss.xml', (_req, res) => {
    res.type('application/rss+xml; charset=utf-8').send(buildRssXml(db));
  });

  // 301 Redirect Manager middleware (#4)
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api') ||
      req.path.startsWith('/admin') ||
      req.path.startsWith('/uploads')
    ) {
      next();
      return;
    }
    const rule = db
      .prepare('SELECT id, to_path, status_code FROM redirects WHERE from_path = ?')
      .get(req.path) as {id: number; to_path: string; status_code: number} | undefined;
    if (rule) {
      db.prepare('UPDATE redirects SET hits = hits + 1 WHERE id = ?').run(rule.id);
      res.redirect(rule.status_code || 301, rule.to_path);
      return;
    }
    next();
  });

  // Local self-hosted media uploads
  fs.mkdirSync(config.uploadsDir, {recursive: true});
  app.use('/uploads', express.static(config.uploadsDir, {maxAge: '7d'}));

  // CMS Admin SPA (/admin)
  if (fs.existsSync(config.cmsWebDistDir)) {
    app.use('/admin', express.static(config.cmsWebDistDir));
    app.get('/admin/*', (_req, res) => {
      res.sendFile(path.join(config.cmsWebDistDir, 'index.html'));
    });
  }

  // Serve built Docusaurus site at root (/) with fresh revalidation
  app.use('/', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/admin') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    express.static(config.docusaurusBuildDir, {maxAge: 0})(req, res, next);
  });
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/admin') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    const indexHtml = path.join(config.docusaurusBuildDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.sendFile(indexHtml);
      return;
    }
    next();
  });

  // Fallback JSON 404 for unknown /api routes
  app.use('/api/*', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  const close = () => {
    builder.stop();
    scheduler.stop();
    db.close();
  };

  return {app, db, scheduler, builder, config, close};
}

// Start HTTP server when invoked directly
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join('server.ts')) ||
  (process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join('server.js')));

if (isDirectRun) {
  const instance = createCmsApp();
  const server = instance.app.listen(instance.config.port, '0.0.0.0', () => {
    console.log(
      `[Docusaurus CMS] Listening on http://0.0.0.0:${instance.config.port} (Admin UI: /admin)`,
    );
  });

  const shutdown = () => {
    server.close(() => {
      instance.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
