import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import {loadConfig, type AppConfig} from './config.js';
import {initDatabase, type DbClient} from './db/database.js';
import {attachAuth, securityHeaders} from './middleware/security.js';
import {createAuthRoutes} from './routes/authRoutes.js';
import {createContentRoutes} from './routes/contentRoutes.js';
import {createMediaRoutes} from './routes/mediaRoutes.js';
import {createOpsRoutes} from './routes/opsRoutes.js';
import {createScheduleRoutes} from './routes/scheduleRoutes.js';
import {purgeExpiredSessions} from './services/auth.js';
import {importExistingDocs} from './services/docusaurusSync.js';
import {ContentScheduler} from './services/scheduler.js';
import {StorageService} from './services/storage.js';

export interface CmsAppInstance {
  app: express.Express;
  db: DbClient;
  scheduler: ContentScheduler;
  config: AppConfig;
  close: () => void;
}

export function createCmsApp(customConfig?: Partial<AppConfig>): CmsAppInstance {
  const config: AppConfig = {...loadConfig(), ...customConfig};
  const db = initDatabase(config.dbPath);
  const storage = new StorageService(config);
  const scheduler = new ContentScheduler(db, config.docsDir);

  // Import existing Docusaurus markdown/MDX files into SQLite on startup
  importExistingDocs(db, config.docsDir);
  purgeExpiredSessions(db);
  scheduler.start(30000);

  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({limit: '2mb'}));
  app.use(attachAuth(db));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      storage: storage.getActiveProvider(),
      timestamp: new Date().toISOString(),
    });
  });

  // API Routes
  app.use('/api', createAuthRoutes(db, config));
  app.use('/api', createContentRoutes(db, config));
  app.use('/api', createMediaRoutes(db, storage));
  app.use('/api', createScheduleRoutes(db, scheduler));
  app.use('/api', createOpsRoutes(db, storage));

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

  // Serve built Docusaurus site at root (/)
  if (fs.existsSync(config.docusaurusBuildDir)) {
    app.use('/', express.static(config.docusaurusBuildDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/admin')) {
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
  }

  // Fallback JSON 404 for unknown /api routes
  app.use('/api/*', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  const close = () => {
    scheduler.stop();
    db.close();
  };

  return {app, db, scheduler, config, close};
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
