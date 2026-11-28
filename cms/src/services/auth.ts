import crypto from 'node:crypto';
import argon2 from 'argon2';
import type {DbClient, UserRole} from '../db/database.js';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

// Mandatory Argon2id baseline: >= 65536 KB memory, >= 3 iterations, >= 4 threads
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

export async function hashUserSecret(plain: string): Promise<string> {
  return argon2.hash(plain, ARGON2_OPTIONS);
}

export async function verifyUserSecret(
  storedHash: string,
  plain: string,
): Promise<boolean> {
  try {
    return await argon2.verify(storedHash, plain);
  } catch {
    return false;
  }
}

export function digestSessionToken(rawToken: string): string {
  // Non-password opaque 256-bit random session token digest using BLAKE2b
  return crypto.createHash('blake2b512').update(rawToken).digest('hex');
}

export function createSession(
  db: DbClient,
  userId: number,
  ttlHours: number,
  meta?: {userAgent?: string; ipAddress?: string},
): {token: string; expiresAt: string} {
  const token = crypto.randomBytes(32).toString('base64url');
  const digest = digestSessionToken(token);
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();

  db.prepare(
    'INSERT INTO sessions (user_id, token_digest, expires_at, user_agent, ip_address) VALUES (?, ?, ?, ?, ?)',
  ).run(
    userId,
    digest,
    expiresAt,
    (meta?.userAgent || '').slice(0, 200),
    (meta?.ipAddress || '').slice(0, 64),
  );

  return {token, expiresAt};
}

export function lookupSessionUser(
  db: DbClient,
  rawToken: string,
): AuthUser | null {
  const digest = digestSessionToken(rawToken);
  const row = db
    .prepare(
      `
      SELECT u.id, u.username, u.email, u.role, u.is_active, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_digest = ?
    `,
    )
    .get(digest) as (AuthUser & {expires_at: string}) | undefined;

  if (!row || !row.is_active) {
    return null;
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_digest = ?').run(digest);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

export function revokeSession(db: DbClient, rawToken: string): void {
  const digest = digestSessionToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_digest = ?').run(digest);
}

export function purgeExpiredSessions(db: DbClient): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(
    new Date().toISOString(),
  );
}
