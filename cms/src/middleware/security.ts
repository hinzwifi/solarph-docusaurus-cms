import crypto from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';
import type {DbClient, UserRole} from '../db/database.js';
import {lookupSessionUser, type AuthUser} from '../services/auth.js';

export interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionToken?: string;
}

export function securityHeaders(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), camera=(), microphone=()',
  );
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const MAX_RATE_BUCKETS = 5000;

export function createAuthRateLimiter(
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    // Prevent unbounded map growth
    if (buckets.size >= MAX_RATE_BUCKETS) {
      for (const [key, b] of buckets.entries()) {
        if (b.resetAt <= now) {
          buckets.delete(key);
        }
      }
      if (buckets.size >= MAX_RATE_BUCKETS) {
        const firstKey = buckets.keys().next().value;
        if (firstKey) buckets.delete(firstKey);
      }
    }

    const existing = buckets.get(ip);
    if (!existing || existing.resetAt <= now) {
      buckets.set(ip, {count: 1, resetAt: now + windowMs});
      next();
      return;
    }

    if (existing.count >= maxAttempts) {
      const retryAfter = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: 'Too many login attempts. Please wait and try again.',
        retryAfterSeconds: retryAfter,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

export function attachAuth(db: DbClient) {
  return (req: AuthedRequest, _res: Response, next: NextFunction): void => {
    const cookieToken = req.cookies?.cms_session as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const rawToken = cookieToken || bearerToken;
    if (rawToken) {
      const user = lookupSessionUser(db, rawToken);
      if (user) {
        req.user = user;
        req.sessionToken = rawToken;
      }
    }

    // Scoped Read-Only API Key support (#20) for GET requests
    if (!req.user && req.method === 'GET') {
      const rawApiKey =
        typeof req.headers['x-api-key'] === 'string'
          ? req.headers['x-api-key'].trim()
          : '';
      if (rawApiKey) {
        const digest = crypto
          .createHash('blake2b512')
          .update(rawApiKey)
          .digest('hex');
        const keyRow = db
          .prepare('SELECT id, name, scopes FROM api_keys WHERE key_digest = ?')
          .get(digest) as {id: number; name: string; scopes: string} | undefined;
        if (keyRow) {
          db.prepare(
            "UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?",
          ).run(keyRow.id);
          req.user = {
            id: 0,
            username: `api:${keyRow.name}`,
            email: 'api-key@local',
            role: 'contributor',
            is_active: 1,
            created_at: new Date().toISOString(),
          };
        }
      }
    }
    next();
  };
}

export function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden. Requires role: ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

export type PermissionAction =
  | 'can_create'
  | 'can_read'
  | 'can_update'
  | 'can_delete'
  | 'can_publish'
  | 'can_moderate';

export function hasContentPermission(
  db: DbClient,
  role: UserRole,
  contentTypeId: number,
  action: PermissionAction,
): boolean {
  if (role === 'admin') {
    return true;
  }
  const row = db
    .prepare(
      `
      SELECT can_create, can_read, can_update, can_delete, can_publish, can_moderate
      FROM permissions
      WHERE role = ? AND content_type_id = ?
    `,
    )
    .get(role, contentTypeId) as Record<PermissionAction, number> | undefined;

  if (!row) {
    // Safe defaults if permission row not explicitly configured
    if (role === 'moderator') return true;
    return action === 'can_create' || action === 'can_read' || action === 'can_update';
  }
  return Boolean(row[action]);
}
