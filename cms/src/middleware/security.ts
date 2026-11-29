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
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "img-src 'self' data: blob: https: http:",
      "style-src 'self' 'unsafe-inline' https:",
      "script-src 'self' 'unsafe-inline' https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https: http:",
    ].join('; '),
  );
  next();
}

export function csrfOriginCheck(allowedOrigins: string[]) {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (safeMethods.has(req.method)) {
      next();
      return;
    }
    // Only enforce Origin/Referer CSRF check on cookie-authenticated browser requests
    const hasCookie = Boolean(req.cookies?.cms_session);
    const hasHeaderAuth = Boolean(
      req.headers.authorization || req.headers['x-api-key'],
    );
    if (!hasCookie || hasHeaderAuth) {
      next();
      return;
    }

    const originHeader = String(req.headers.origin || '').trim();
    const refererHeader = String(req.headers.referer || '').trim();
    const sourceOrigin =
      originHeader ||
      (() => {
        try {
          return refererHeader ? new URL(refererHeader).origin : '';
        } catch {
          return '';
        }
      })();

    if (!sourceOrigin) {
      next();
      return;
    }

    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim();
    const proto = forwardedProto || req.protocol || 'http';
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim();
    const sameOrigin = host ? `${proto}://${host}` : '';

    if (
      sourceOrigin === sameOrigin ||
      allowedOrigins.includes(sourceOrigin) ||
      allowedOrigins.includes('*')
    ) {
      next();
      return;
    }

    res.status(403).json({error: 'CSRF origin check failed.'});
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const MAX_RATE_BUCKETS = 5000;

export function getClientIp(req: Request): string {
  // Prefer Cloudflare Tunnel header when present, else Express trust-proxy req.ip
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

export function createAuthRateLimiter(
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
  errorMessage = 'Too many attempts. Please wait and try again.',
) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = getClientIp(req);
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
        error: errorMessage,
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
