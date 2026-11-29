import {Router} from 'express';
import {z} from 'zod';
import type {AppConfig} from '../config.js';
import type {DbClient, UserRole} from '../db/database.js';
import {
  createAuthRateLimiter,
  getClientIp,
  requireAuth,
  requireRoles,
  type AuthedRequest,
} from '../middleware/security.js';
import type {AppriseNotifier} from '../services/notifier.js';
import {
  createSession,
  digestSessionToken,
  hashUserSecret,
  revokeSession,
  verifyUserSecret,
} from '../services/auth.js';
import {recordAudit} from '../services/audit.js';
import {
  buildTotpQrDataUrl,
  generateTotpSecret,
  verifyTotpCode,
} from '../services/totp.js';

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, ., _, -'),
  email: z.string().trim().email().max(120),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
  totpCode: z.string().trim().optional(),
});

const roleSchema = z.object({
  role: z.enum(['moderator', 'contributor']),
});

const transferAdminSchema = z.object({
  targetUserId: z.number().int().positive(),
  currentPassword: z.string().min(1),
  newRoleForSelf: z.enum(['moderator', 'contributor']).default('moderator'),
});

export function createAuthRoutes(
  db: DbClient,
  config: AppConfig,
  notifier?: AppriseNotifier,
): Router {
  const router = Router();
  const authLimiter = createAuthRateLimiter(5, 15 * 60 * 1000);
  const failedByIp = new Map<string, {count: number; resetAt: number}>();

  function isRegistrationAllowed(): boolean {
    const row = db
      .prepare("SELECT value_json FROM cms_settings WHERE key = 'registration_enabled'")
      .get() as {value_json: string} | undefined;
    if (!row) return true;
    return row.value_json !== 'false' && row.value_json !== '"false"';
  }

  function noteFailedLogin(ip: string, identifier: string): void {
    const now = Date.now();
    if (failedByIp.size > 2000) {
      for (const [k, v] of failedByIp.entries()) {
        if (v.resetAt <= now) failedByIp.delete(k);
      }
    }
    const existing = failedByIp.get(ip);
    const nextCount = !existing || existing.resetAt <= now ? 1 : existing.count + 1;
    failedByIp.set(ip, {count: nextCount, resetAt: now + 15 * 60 * 1000});
    if (nextCount >= 3) {
      recordAudit(
        db,
        undefined,
        'auth.login_failed',
        'auth',
        ip,
        `${nextCount} failed login attempts for "${identifier}" from ${ip}`,
      );
      notifier?.notifyAsync(
        'security',
        'Repeated Failed Login Attempts',
        `${nextCount} failed login attempts for "${identifier}" from IP ${ip}.`,
        'warning',
      );
    }
  }

  router.get('/auth/setup-status', (_req, res) => {
    const row = db
      .prepare('SELECT COUNT(*) as count FROM users')
      .get() as {count: number};
    res.json({
      hasUsers: row.count > 0,
      userCount: row.count,
      registrationEnabled: row.count === 0 || isRegistrationAllowed(),
    });
  });

  router.post('/auth/register', authLimiter, async (req, res) => {
    const userCount = (
      db.prepare('SELECT COUNT(*) as count FROM users').get() as {count: number}
    ).count;
    if (userCount > 0 && !isRegistrationAllowed()) {
      res.status(403).json({
        error: 'Public registration is disabled by the administrator.',
      });
      return;
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid registration payload.',
      });
      return;
    }

    const {username, email, password} = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = ? OR lower(username) = ?')
      .get(normalizedEmail, username.toLowerCase());
    if (existing) {
      res.status(409).json({error: 'Username or email is already registered.'});
      return;
    }

    const passwordHash = await hashUserSecret(password);

    // Atomically assign 'admin' to the very first user, 'contributor' to everyone else
    const createUserTx = db.transaction(() => {
      const countRow = db
        .prepare('SELECT COUNT(*) as count FROM users')
        .get() as {count: number};
      const assignedRole: UserRole = countRow.count === 0 ? 'admin' : 'contributor';

      const info = db
        .prepare(
          `
          INSERT INTO users (username, email, password_hash, role)
          VALUES (?, ?, ?, ?)
        `,
        )
        .run(username, normalizedEmail, passwordHash, assignedRole);

      return {
        id: Number(info.lastInsertRowid),
        username,
        email: normalizedEmail,
        role: assignedRole,
      };
    });

    const created = createUserTx();
    const session = createSession(db, created.id, config.sessionTtlHours);

    res.cookie('cms_session', session.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.nodeEnv === 'production',
      expires: new Date(session.expiresAt),
    });

    res.status(201).json({
      user: created,
      token: session.token,
      message:
        created.role === 'admin'
          ? 'First account created and assigned Admin role.'
          : 'Account created with Contributor role.',
    });
  });

  router.post('/auth/login', authLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Please enter your username/email and password.'});
      return;
    }

    const {identifier, password, totpCode} = parsed.data;
    const lower = identifier.toLowerCase();
    const userRow = db
      .prepare(
        `
        SELECT id, username, email, password_hash, role, is_active, totp_secret, totp_enabled, created_at
        FROM users
        WHERE lower(email) = ? OR lower(username) = ?
      `,
      )
      .get(lower, lower) as
      | {
          id: number;
          username: string;
          email: string;
          password_hash: string;
          role: UserRole;
          is_active: number;
          totp_secret: string | null;
          totp_enabled: number;
          created_at: string;
        }
      | undefined;

    const clientIp = getClientIp(req);
    if (!userRow || !userRow.is_active) {
      noteFailedLogin(clientIp, identifier);
      res.status(401).json({error: 'Invalid credentials.'});
      return;
    }

    const valid = await verifyUserSecret(userRow.password_hash, password);
    if (!valid) {
      noteFailedLogin(clientIp, identifier);
      res.status(401).json({error: 'Invalid credentials.'});
      return;
    }

    if (userRow.totp_enabled && userRow.totp_secret) {
      if (!totpCode) {
        res.status(200).json({requires2fa: true});
        return;
      }
      if (!verifyTotpCode(userRow.totp_secret, totpCode)) {
        noteFailedLogin(clientIp, identifier);
        res.status(401).json({error: 'Invalid 2FA authenticator code.'});
        return;
      }
    }

    failedByIp.delete(clientIp);
    const session = createSession(db, userRow.id, config.sessionTtlHours, {
      userAgent: req.headers['user-agent'] || '',
      ipAddress: clientIp,
    });
    res.cookie('cms_session', session.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.nodeEnv === 'production' && req.protocol === 'https',
      expires: new Date(session.expiresAt),
    });

    res.json({
      user: {
        id: userRow.id,
        username: userRow.username,
        email: userRow.email,
        role: userRow.role,
        created_at: userRow.created_at,
      },
      token: session.token,
    });
  });

  router.post('/auth/logout', (req: AuthedRequest, res) => {
    if (req.sessionToken) {
      revokeSession(db, req.sessionToken);
    }
    res.clearCookie('cms_session');
    res.json({ok: true});
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const permissions = db
      .prepare(
        `
        SELECT p.*, ct.slug as content_type_slug, ct.name as content_type_name
        FROM permissions p
        LEFT JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.role = ?
      `,
      )
      .all(req.user!.role);

    const totpRow = db
      .prepare('SELECT totp_enabled FROM users WHERE id = ?')
      .get(req.user!.id) as {totp_enabled: number} | undefined;

    res.json({
      user: {...req.user, totp_enabled: Boolean(totpRow?.totp_enabled)},
      permissions,
    });
  });

  // --- Two-Factor Authentication (TOTP) ---
  router.post('/auth/2fa/setup', requireAuth, async (req: AuthedRequest, res) => {
    const secret = generateTotpSecret();
    db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?').run(
      secret,
      req.user!.id,
    );
    const qr = await buildTotpQrDataUrl(req.user!.username, secret);
    res.json({secret, ...qr});
  });

  router.post('/auth/2fa/enable', requireAuth, (req: AuthedRequest, res) => {
    const code = String(req.body?.code || '');
    const row = db
      .prepare('SELECT totp_secret FROM users WHERE id = ?')
      .get(req.user!.id) as {totp_secret: string | null} | undefined;
    if (!row?.totp_secret || !verifyTotpCode(row.totp_secret, code)) {
      res.status(400).json({error: 'Invalid 6-digit authenticator code.'});
      return;
    }
    db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(req.user!.id);
    recordAudit(db, req.user, 'auth.2fa_enabled', 'user', req.user!.id, 'Enabled TOTP 2FA');
    res.json({ok: true});
  });

  router.post('/auth/2fa/disable', requireAuth, async (req: AuthedRequest, res) => {
    const password = String(req.body?.password || '');
    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(req.user!.id) as {password_hash: string} | undefined;
    if (!row || !(await verifyUserSecret(row.password_hash, password))) {
      res.status(401).json({error: 'Incorrect password.'});
      return;
    }
    db.prepare('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?').run(
      req.user!.id,
    );
    recordAudit(db, req.user, 'auth.2fa_disabled', 'user', req.user!.id, 'Disabled TOTP 2FA');
    res.json({ok: true});
  });

  // --- Active Sessions Manager ---
  router.get('/auth/sessions', requireAuth, (req: AuthedRequest, res) => {
    const currentDigest = req.sessionToken ? digestSessionToken(req.sessionToken) : '';
    const rows = db
      .prepare(
        `
        SELECT id, token_digest, user_agent, ip_address, expires_at, created_at
        FROM sessions
        WHERE user_id = ? AND expires_at > ?
        ORDER BY created_at DESC
      `,
      )
      .all(req.user!.id, new Date().toISOString()) as {
      id: number;
      token_digest: string;
      user_agent: string;
      ip_address: string;
      expires_at: string;
      created_at: string;
    }[];

    res.json({
      sessions: rows.map((r) => ({
        id: r.id,
        user_agent: r.user_agent || 'Unknown device',
        ip_address: r.ip_address || '',
        expires_at: r.expires_at,
        created_at: r.created_at,
        is_current: r.token_digest === currentDigest,
      })),
    });
  });

  router.delete('/auth/sessions/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(id, req.user!.id);
    res.json({ok: true});
  });

  router.post('/auth/sessions/revoke-others', requireAuth, (req: AuthedRequest, res) => {
    const currentDigest = req.sessionToken ? digestSessionToken(req.sessionToken) : '';
    const info = db
      .prepare('DELETE FROM sessions WHERE user_id = ? AND token_digest != ?')
      .run(req.user!.id, currentDigest);
    recordAudit(
      db,
      req.user,
      'auth.sessions_revoked',
      'user',
      req.user!.id,
      `Signed out ${info.changes} other session(s)`,
    );
    res.json({ok: true, revoked: info.changes});
  });

  // User management (hide email from moderators; only admins see emails)
  router.get(
    '/users',
    requireRoles('admin', 'moderator'),
    (req: AuthedRequest, res) => {
      const isAdmin = req.user?.role === 'admin';
      const sql = isAdmin
        ? `
          SELECT id, username, email, role, is_active, created_at, updated_at
          FROM users
          ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END, created_at ASC
        `
        : `
          SELECT id, username, role, is_active, created_at, updated_at
          FROM users
          ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END, created_at ASC
        `;
      const users = db.prepare(sql).all();
      res.json({users});
    },
  );

  // Admin promotes Contributor -> Moderator or demotes Moderator -> Contributor
  router.patch(
    '/users/:id/role',
    requireRoles('admin'),
    (req: AuthedRequest, res) => {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({error: 'Invalid user ID.'});
        return;
      }
      if (targetId === req.user!.id) {
        res.status(400).json({
          error: 'Use the Transfer Admin flow to step down from Admin role.',
        });
        return;
      }

      const parsed = roleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Role must be moderator or contributor.'});
        return;
      }

      const target = db
        .prepare('SELECT id, role FROM users WHERE id = ?')
        .get(targetId) as {id: number; role: UserRole} | undefined;

      if (!target) {
        res.status(404).json({error: 'User not found.'});
        return;
      }
      if (target.role === 'admin') {
        res.status(400).json({error: 'Cannot directly demote another admin.'});
        return;
      }

      db.prepare(
        "UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(parsed.data.role, targetId);

      recordAudit(
        db,
        req.user,
        'user.role_change',
        'user',
        targetId,
        `Changed role to ${parsed.data.role}`,
      );

      const updated = db
        .prepare('SELECT id, username, email, role, is_active, created_at FROM users WHERE id = ?')
        .get(targetId);

      res.json({user: updated});
    },
  );

  // Admin hands down Admin role to an existing Moderator
  router.post(
    '/users/transfer-admin',
    requireRoles('admin'),
    async (req: AuthedRequest, res) => {
      const parsed = transferAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Provide a valid target moderator and current password.'});
        return;
      }

      const {targetUserId, currentPassword, newRoleForSelf} = parsed.data;
      if (targetUserId === req.user!.id) {
        res.status(400).json({error: 'You are already the admin.'});
        return;
      }

      const selfRow = db
        .prepare('SELECT id, password_hash FROM users WHERE id = ?')
        .get(req.user!.id) as {id: number; password_hash: string} | undefined;

      if (!selfRow) {
        res.status(404).json({error: 'Current admin account not found.'});
        return;
      }

      const ok = await verifyUserSecret(selfRow.password_hash, currentPassword);
      if (!ok) {
        res.status(401).json({error: 'Current password is incorrect.'});
        return;
      }

      const target = db
        .prepare('SELECT id, username, role, is_active FROM users WHERE id = ?')
        .get(targetUserId) as
        | {id: number; username: string; role: UserRole; is_active: number}
        | undefined;

      if (!target || !target.is_active) {
        res.status(404).json({error: 'Target user not found or inactive.'});
        return;
      }
      if (target.role !== 'moderator') {
        res.status(400).json({
          error: 'Admin role can only be handed down to an active Moderator. Promote them to Moderator first.',
        });
        return;
      }

      const transferTx = db.transaction(() => {
        db.prepare(
          "UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ?",
        ).run(target.id);
        db.prepare(
          "UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?",
        ).run(newRoleForSelf, req.user!.id);
      });
      transferTx();

      recordAudit(
        db,
        req.user,
        'user.transfer_admin',
        'user',
        target.id,
        `Handed down Admin to ${target.username}; self role -> ${newRoleForSelf}`,
      );

      res.json({
        ok: true,
        newAdminId: target.id,
        newAdminUsername: target.username,
        previousAdminNewRole: newRoleForSelf,
      });
    },
  );

  return router;
}
