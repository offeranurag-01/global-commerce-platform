/**
 * Shared hosting has no shell for `create-admin`. If ADMIN_BOOTSTRAP_EMAIL and
 * ADMIN_BOOTSTRAP_PASSWORD are set AND no admin exists yet, create the owner admin once.
 * It never changes an existing admin, so leaving the variables set cannot reset a password;
 * remove them after first login anyway. MFA enrolment is forced at first login.
 */
import { hashPassword } from '@gacp/api/security';

export async function bootstrapAdmin(db, env = process.env) {
  const email = env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase(), pw = env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || !pw) return 'not requested';
  if (pw.length < 12) return 'refused: password shorter than 12 characters';
  const existing = await db.query(`SELECT count(*)::int AS n FROM users WHERE is_admin`);
  if (existing.rows[0].n > 0) return 'skipped: an admin already exists';
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,$2,true)`, [email, await hashPassword(pw)]);
  await db.query(`INSERT INTO user_roles (user_id, role_id) SELECT u.id, r.id FROM users u, roles r WHERE u.email=$1 AND r.name='owner' ON CONFLICT DO NOTHING`, [email]);
  return `created admin ${email}`;
}
