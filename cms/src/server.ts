import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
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
import {LruCache} from './services/cache.js';
import {DocusaurusBuilder} from './services/docusaurusBuilder.js';
import {importExistingDocs, registerSnippetLoader} from './services/docusaurusSync.js';
import {logEvent, requestLoggerMiddleware} from './services/logger.js';
import {AppriseNotifier} from './services/notifier.js';
import {clearOgImageCache, generateOgImagePng} from './services/ogService.js';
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

function buildSitemapXml(db: DbClient, siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '');
  const posts = db
    .prepare(
      `
      SELECT slug, updated_at
      FROM posts
      WHERE status = 'published'
      ORDER BY updated_at DESC
      LIMIT 2000
    `,
    )
    .all() as {slug: string; updated_at: string}[];

  const urls = [
    `<url><loc>${base}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    ...posts.map((p) => {
      const clean = p.slug.replace(/^\/+/, '');
      const lastmod = (p.updated_at || new Date().toISOString()).slice(0, 10);
      return `<url><loc>${base}/docs/${encodeURI(clean)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq></url>`;
    }),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function createCmsApp(customConfig?: Partial<AppConfig>): CmsAppInstance {
  const config: AppConfig = {...loadConfig(), ...customConfig};
  const db = initDatabase(config.dbPath);
  const secretBox = new SecretBox(config.dbPath);
  const storage = new StorageService(config);
  applySavedStorageConfig(db, storage, secretBox);
  const notifier = new AppriseNotifier(db, secretBox);

  // #3 Bounded LRU cache for public read endpoints + hot static HTML pages (purged on write / build swap)
  const publicCache = new LruCache<{contentType: string; body: string}>(100, 30_000);
  const htmlPageCache = new LruCache<{raw: Buffer; gzip: Buffer; etag: string}>(120, 5 * 60_000);
  let redirectsCache: Map<string, {id: number; to_path: string; status_code: number}> | null = null;
  let redirectsLoadedAt = 0;

  const getRedirectsMap = () => {
    const now = Date.now();
    if (!redirectsCache || now - redirectsLoadedAt > 60_000) {
      const rows = db
        .prepare('SELECT id, from_path, to_path, status_code FROM redirects')
        .all() as {id: number; from_path: string; to_path: string; status_code: number}[];
      const map = new Map<string, {id: number; to_path: string; status_code: number}>();
      for (const r of rows) {
        map.set(r.from_path, {id: r.id, to_path: r.to_path, status_code: r.status_code});
      }
      redirectsCache = map;
      redirectsLoadedAt = now;
    }
    return redirectsCache;
  };

  let cachedStaticDir = '';
  let cachedStaticHandler: express.RequestHandler | null = null;

  const invalidatePublicCaches = () => {
    publicCache.clear();
    htmlPageCache.clear();
    cachedStaticDir = '';
    cachedStaticHandler = null;
    clearOgImageCache();
  };

  const builder = new DocusaurusBuilder(
    config.repoRoot,
    config.nodeEnv !== 'test',
    {
      buildDir: config.docusaurusBuildDir,
      slotsRoot: path.join(path.dirname(config.dbPath), 'builds'),
      db,
      notifier,
      onBuildSwapped: invalidatePublicCaches,
    },
  );
  const triggerDocsRebuild = () => {
    invalidatePublicCaches();
    builder.triggerRebuild({debounceMs: 5000});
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
  registerSnippetLoader((slug: string) => {
    try {
      const row = db
        .prepare('SELECT content_mdx FROM snippets WHERE slug = ?')
        .get(slug) as {content_mdx: string} | undefined;
      return row?.content_mdx ?? null;
    } catch {
      return null;
    }
  });
  importExistingDocs(db, config.docsDir);
  purgeExpiredSessions(db);
  scheduler.start(30000);

  const app = express();
  app.disable('x-powered-by');
  // #10 Reverse Proxy (cloudflared / Nginx Proxy Manager / Caddy / Traefik)
  app.set('trust proxy', config.trustProxy);
  app.use(requestLoggerMiddleware);
  app.use(securityHeaders);
  // Only run CORS, cookies, JSON body parsing, CSRF, and session auth on /api routes
  app.use('/api', (req, res, next) => {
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
  app.use('/api', cookieParser());
  app.use('/api', express.json({limit: '2mb'}));
  app.use('/api', csrfOriginCheck(config.allowedOrigins));
  app.use('/api', attachAuth(db));

  // #2 Lightweight gzip compression for JSON/text/XML API responses > 1KB
  app.use('/api', (req, res, next) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!acceptEnc.includes('gzip') || req.method === 'HEAD') {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      const payload = Buffer.from(JSON.stringify(body), 'utf8');
      if (payload.length < 1024) {
        return origJson(body);
      }
      const compressed = zlib.gzipSync(payload, {level: 6});
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.type('application/json; charset=utf-8');
      res.setHeader('Content-Length', String(compressed.length));
      return res.send(compressed);
    }) as typeof res.json;
    next();
  });

  // Invalidate public cache & redirects cache automatically on any authenticated write mutation
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      res.on('finish', () => {
        if (res.statusCode < 400 && !req.path.startsWith('/analytics/track')) {
          publicCache.clear();
          if (req.path.startsWith('/redirects')) {
            redirectsCache = null;
          }
        }
      });
    }
    next();
  });

  // #3 Cache public GET /api/public/watchers and /api/public/feed.json in bounded LRU
  app.use(['/api/public/watchers', '/api/public/feed.json'], (req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    const cacheKey = req.originalUrl;
    const hit = publicCache.get(cacheKey);
    if (hit) {
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.type(hit.contentType).send(hit.body);
      return;
    }
    const origSend = res.send.bind(res);
    res.send = ((chunk: unknown) => {
      if (res.statusCode === 200 && typeof chunk === 'string') {
        publicCache.set(cacheKey, {
          contentType: String(res.getHeader('content-type') || 'application/json'),
          body: chunk,
        });
      }
      res.setHeader('X-Cache', 'MISS');
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return origSend(chunk);
    }) as typeof res.send;
    next();
  });

  // #10 Deep Readiness & Healthcheck endpoint
  app.get('/api/health', (_req, res) => {
    let dbOk = false;
    try {
      const row = db.prepare('SELECT 1 as ok').get() as {ok: number} | undefined;
      dbOk = row?.ok === 1;
    } catch {
      dbOk = false;
    }

    const buildReady = fs.existsSync(path.join(builder.getActiveBuildDir(), 'index.html'));
    let freeDiskMb: number | null = null;
    try {
      const statfs = fs.statfsSync(path.dirname(config.dbPath));
      freeDiskMb = Math.round((statfs.bavail * statfs.bsize) / (1024 * 1024));
    } catch {
      freeDiskMb = null;
    }

    const mem = process.memoryUsage();
    const buildStatus = builder.getStatus();
    const activeDir = builder.getActiveBuildDir();
    let dbSizeKb = 0;
    try {
      if (config.dbPath !== ':memory:' && fs.existsSync(config.dbPath)) {
        dbSizeKb = Math.round(fs.statSync(config.dbPath).size / 1024);
      }
    } catch {
      dbSizeKb = 0;
    }
    const ok = dbOk;

    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      dbOk,
      dbSizeKb,
      buildReady,
      building: buildStatus.building,
      hasPreviousBuild: buildStatus.hasPreviousBuild,
      activeBuildSlot: path.basename(activeDir),
      lastBuildDurationMs: buildStatus.lastDurationMs,
      lastBuildSuccessAt: buildStatus.lastSuccessAt,
      htmlCacheEntries: htmlPageCache.size,
      apiCacheEntries: publicCache.size,
      storage: storage.getActiveProvider(),
      freeDiskMb,
      memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Docusaurus live rebuild status, manual trigger, cancel & #1 rollback
  app.get('/api/docusaurus/status', requireAuth, (_req, res) => {
    res.json(builder.getStatus());
  });
  app.post(
    '/api/docusaurus/rebuild',
    requireRoles('admin', 'moderator'),
    (req, res) => {
      const minify =
        typeof req.body?.minify === 'boolean' ? req.body.minify : undefined;
      res.status(202).json(builder.triggerRebuild({immediate: true, minify}));
    },
  );
  app.post(
    '/api/docusaurus/cancel',
    requireRoles('admin', 'moderator'),
    (_req, res) => {
      res.json(builder.cancelBuild());
    },
  );
  app.post(
    '/api/docusaurus/rollback',
    requireRoles('admin', 'moderator'),
    (_req, res) => {
      try {
        res.json(builder.rollbackBuild());
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Rollback failed.',
        });
      }
    },
  );

  // Feature #3: Dynamic Auto-Generated OpenGraph PNG social card
  app.get('/api/public/og/:slug.png', async (req, res) => {
    const slug = String(req.params.slug || 'default').slice(0, 140);
    try {
      const png = await generateOgImagePng(db, config.repoRoot, slug);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.send(png);
    } catch {
      res.status(500).json({error: 'Failed to generate OpenGraph image.'});
    }
  });

  // API Routes
  app.use('/api', createAuthRoutes(db, config, notifier));
  app.use('/api', createContentRoutes(db, config, triggerDocsRebuild, notifier));
  app.use('/api', createMediaRoutes(db, storage));
  app.use('/api', createScheduleRoutes(db, scheduler));
  app.use('/api', createOpsRoutes(db, storage, config, notifier, triggerDocsRebuild, secretBox));
  app.use('/api', createExtraRoutes(db, config, notifier, triggerDocsRebuild));
  app.use('/api', createServerRoutes(db, storage, config, triggerDocsRebuild, secretBox));
  app.use('/api', createWatcherRoutes(db, storage, notifier));

  // Public RSS Feed (#9) with LRU cache
  app.get('/rss.xml', (_req, res) => {
    const hit = publicCache.get('/rss.xml');
    if (hit) {
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      res.type(hit.contentType).send(hit.body);
      return;
    }
    const xml = buildRssXml(db);
    publicCache.set('/rss.xml', {contentType: 'application/rss+xml; charset=utf-8', body: xml}, 120_000);
    res.setHeader('X-Cache', 'MISS');
    res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
    res.type('application/rss+xml; charset=utf-8').send(xml);
  });

  // Feature #3: Dynamic robots.txt & sitemap.xml
  app.get('/robots.txt', (_req, res) => {
    const row = db
      .prepare("SELECT value_json FROM cms_settings WHERE key = 'robots_txt'")
      .get() as {value_json: string} | undefined;
    let body = `User-agent: *\nAllow: /\nSitemap: ${config.siteUrl.replace(/\/+$/, '')}/sitemap.xml\n`;
    if (row?.value_json) {
      try {
        body = JSON.parse(row.value_json);
      } catch {
        body = row.value_json;
      }
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('text/plain; charset=utf-8').send(body);
  });

  app.get('/sitemap.xml', (_req, res, next) => {
    const staticSitemap = path.join(builder.getActiveBuildDir(), 'sitemap.xml');
    if (fs.existsSync(staticSitemap)) {
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.sendFile(staticSitemap);
      return;
    }
    const hit = publicCache.get('/sitemap.xml');
    if (hit) {
      res.type(hit.contentType).send(hit.body);
      return;
    }
    const xml = buildSitemapXml(db, config.siteUrl);
    publicCache.set('/sitemap.xml', {contentType: 'application/xml; charset=utf-8', body: xml}, 120_000);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('application/xml; charset=utf-8').send(xml);
    void next;
  });

  // 301 Redirect Manager middleware (#4) — served from in-memory Map (0 SQLite reads on miss)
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
    const rule = getRedirectsMap().get(req.path);
    if (rule) {
      db.prepare('UPDATE redirects SET hits = hits + 1 WHERE id = ?').run(rule.id);
      res.redirect(rule.status_code || 301, rule.to_path);
      return;
    }
    next();
  });

  // Local self-hosted media uploads (#2 long-lived cache)
  fs.mkdirSync(config.uploadsDir, {recursive: true});
  app.use(
    '/uploads',
    express.static(config.uploadsDir, {
      maxAge: '7d',
      etag: true,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      },
    }),
  );

  // Serve local offline mermaid.min.js for the Admin Live Docusaurus Preview (zero bundle bloat)
  const mermaidVendorPath = path.join(
    config.repoRoot,
    'node_modules',
    'mermaid',
    'dist',
    'mermaid.min.js',
  );
  if (fs.existsSync(mermaidVendorPath)) {
    app.get('/admin/vendor/mermaid.min.js', (_req, res) => {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.type('application/javascript; charset=utf-8').sendFile(mermaidVendorPath);
    });
  }

  // CMS Admin SPA (/admin)
  if (fs.existsSync(config.cmsWebDistDir)) {
    app.use('/admin', express.static(config.cmsWebDistDir, {maxAge: '1d'}));
    app.get('/admin/*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(config.cmsWebDistDir, 'index.html'));
    });
  }

  // #1 & #2 High-throughput RAM HTML cache + cached express.static per active Blue-Green slot
  const getStaticHandler = () => {
    const activeDir = builder.getActiveBuildDir();
    if (!cachedStaticHandler || cachedStaticDir !== activeDir) {
      cachedStaticDir = activeDir;
      cachedStaticHandler = express.static(activeDir, {
        etag: true,
        setHeaders: (staticRes, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            staticRes.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            staticRes.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
          } else {
            staticRes.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
          }
        },
      });
    }
    return {activeDir, handler: cachedStaticHandler};
  };

  const serveCachedHtml = (
    req: express.Request,
    res: express.Response,
    cacheKey: string,
    filePath: string,
  ): boolean => {
    let entry = htmlPageCache.get(cacheKey);
    if (!entry) {
      if (!fs.existsSync(filePath)) return false;
      const raw = fs.readFileSync(filePath);
      const gzip = zlib.gzipSync(raw, {level: 6});
      const etag = `W/"${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16)}"`;
      entry = {raw, gzip, etag};
      htmlPageCache.set(cacheKey, entry);
    }
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
    res.setHeader('ETag', entry.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('X-Cache', 'HIT-RAM');
    if (req.headers['if-none-match'] === entry.etag) {
      res.status(304).end();
      return true;
    }
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (acceptEnc.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gzip.length));
      res.end(req.method === 'HEAD' ? undefined : entry.gzip);
    } else {
      res.setHeader('Content-Length', String(entry.raw.length));
      res.end(req.method === 'HEAD' ? undefined : entry.raw);
    }
    return true;
  };

  app.use('/', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/admin') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    const {activeDir, handler} = getStaticHandler();
    // Fast RAM path for HTML routes (no file extension or .html)
    if ((req.method === 'GET' || req.method === 'HEAD') && !path.posix.extname(req.path)) {
      const cleanRel = req.path.replace(/^\/+/, '').replace(/\.\./g, '');
      const candidate = cleanRel
        ? path.join(activeDir, cleanRel, 'index.html')
        : path.join(activeDir, 'index.html');
      if (serveCachedHtml(req, res, `${activeDir}:${req.path}`, candidate)) {
        return;
      }
    }
    handler(req, res, next);
  });
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/admin') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    const activeDir = builder.getActiveBuildDir();
    const indexHtml = path.join(activeDir, 'index.html');
    if (serveCachedHtml(req, res, `${activeDir}:/index.html`, indexHtml)) {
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
    publicCache.clear();
    htmlPageCache.clear();
    redirectsCache = null;
    clearOgImageCache();
    db.close();
  };

  return {app, db, scheduler, builder, config, close};
}

// Start HTTP server when invoked directly
const isDirectRun =
  (process.argv[1] &&
    path.resolve(process.argv[1]).endsWith(path.join('server.ts'))) ||
  (process.argv[1] &&
    path.resolve(process.argv[1]).endsWith(path.join('server.js')));

if (isDirectRun) {
  const instance = createCmsApp();
  const server = instance.app.listen(instance.config.port, '0.0.0.0', () => {
    logEvent('info', 'cms_server_started', {
      port: instance.config.port,
      adminUi: '/admin',
      storage: instance.config.storageProvider,
    });
  });

  // #7 Graceful shutdown with 10s safety force-exit timer
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logEvent('info', 'cms_server_shutdown', {signal});
    const forceTimer = setTimeout(() => {
      logEvent('error', 'cms_server_forced_exit', {signal});
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      instance.close();
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
