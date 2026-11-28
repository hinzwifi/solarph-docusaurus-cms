import type {DbClient} from '../db/database.js';
import type {AuthUser} from './auth.js';

export function recordAudit(
  db: DbClient,
  actor: AuthUser | null | undefined,
  action: string,
  targetType: string,
  targetId: string | number,
  details = '',
): void {
  try {
    db.prepare(
      `
      INSERT INTO audit_logs (actor_id, actor_username, actor_role, action, target_type, target_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      actor?.id ?? null,
      actor?.username ?? 'system',
      actor?.role ?? 'system',
      action,
      targetType,
      String(targetId),
      details.slice(0, 500),
    );
  } catch {
    // Never break primary operations if audit insert fails
  }
}
