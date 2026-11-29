import {Router} from 'express';
import multer from 'multer';
import type {StorageProviderType} from '../config.js';
import type {DbClient} from '../db/database.js';
import {
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import {isAllowedMimeType, type StorageService} from '../services/storage.js';

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per file
    files: 10,
  },
});

export function createMediaRoutes(
  db: DbClient,
  storage: StorageService,
): Router {
  const router = Router();

  router.get('/media', requireAuth, (req, res) => {
    const provider =
      typeof req.query.provider === 'string' ? req.query.provider : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const conditions: string[] = [];
    const params: string[] = [];

    if (provider && ['local', 's3', 'r2'].includes(provider)) {
      conditions.push('m.storage_provider = ?');
      params.push(provider);
    }
    if (q) {
      conditions.push('(m.original_name LIKE ? OR m.alt_text LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const items = db
      .prepare(
        `
        SELECT m.*, u.username as uploaded_by_username
        FROM media m
        LEFT JOIN users u ON u.id = m.uploaded_by
        ${whereSql}
        ORDER BY m.created_at DESC
        LIMIT 200
      `,
      )
      .all(...params);

    res.json({
      media: items,
      storage: storage.getProviderSummary(),
    });
  });

  router.post(
    '/media/upload',
    requireAuth,
    uploadMiddleware.array('files', 10),
    async (req: AuthedRequest, res) => {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({error: 'No files uploaded.'});
        return;
      }

      const providerParam =
        typeof req.body?.provider === 'string' ? req.body.provider : undefined;
      const providerOverride: StorageProviderType | undefined =
        providerParam === 'local' || providerParam === 's3' || providerParam === 'r2'
          ? providerParam
          : undefined;

      const uploaded: unknown[] = [];
      try {
        for (const file of files) {
          if (!isAllowedMimeType(file.mimetype)) {
            res.status(400).json({
              error: `Unsupported file type: ${file.mimetype}`,
            });
            return;
          }
          const stored = await storage.upload(
            file.buffer,
            file.originalname,
            file.mimetype,
            providerOverride,
          );
          const info = db
            .prepare(
              `
              INSERT INTO media (
                filename, original_name, mime_type, size_bytes,
                storage_provider, storage_key, url, thumb_url, alt_text, uploaded_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            )
            .run(
              stored.filename,
              file.originalname,
              stored.mimeType,
              stored.sizeBytes,
              stored.provider,
              stored.storageKey,
              stored.url,
              stored.thumbUrl,
              file.originalname.replace(/\.[^.]+$/, ''),
              req.user!.id,
            );
          const record = db
            .prepare('SELECT * FROM media WHERE id = ?')
            .get(Number(info.lastInsertRowid));
          uploaded.push(record);
        }
        res.status(201).json({media: uploaded});
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Media upload failed.';
        const status = msg.includes('File signature') ? 400 : 500;
        res.status(status).json({error: msg});
      }
    },
  );

  router.post(
    '/media/bulk-delete',
    requireRoles('admin', 'moderator'),
    async (req, res) => {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      if (ids.length === 0) {
        res.status(400).json({error: 'Provide at least one media ID.'});
        return;
      }

      let deleted = 0;
      for (const id of ids) {
        const row = db
          .prepare('SELECT id, storage_key, storage_provider FROM media WHERE id = ?')
          .get(id) as
          | {id: number; storage_key: string; storage_provider: StorageProviderType}
          | undefined;
        if (!row) continue;
        await storage.delete(row.storage_key, row.storage_provider);
        db.prepare('DELETE FROM media WHERE id = ?').run(id);
        deleted += 1;
      }

      res.json({ok: true, deleted});
    },
  );

  router.delete(
    '/media/:id',
    requireRoles('admin', 'moderator'),
    async (req, res) => {
      const id = Number(req.params.id);
      const row = db
        .prepare('SELECT id, storage_key, storage_provider FROM media WHERE id = ?')
        .get(id) as
        | {id: number; storage_key: string; storage_provider: StorageProviderType}
        | undefined;
      if (!row) {
        res.status(404).json({error: 'Media item not found.'});
        return;
      }
      await storage.delete(row.storage_key, row.storage_provider);
      db.prepare('DELETE FROM media WHERE id = ?').run(id);
      res.json({ok: true});
    },
  );

  return router;
}
