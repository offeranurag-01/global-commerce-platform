/** Usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node dist/create-admin.js  (password ≥ 12 chars; MFA enrolment is forced at first login) */
import { createPool } from '@gacp/db';
import { hashPassword } from './security.js';
const email = process.env.ADMIN_EMAIL, pw = process.env.ADMIN_PASSWORD;
if (!email || !pw) { console.error('ADMIN_EMAIL and ADMIN_PASSWORD required'); process.exit(1); }
const db = createPool();
const hash = await hashPassword(pw);
await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,$2,true) ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, is_admin=true`, [email, hash]);
await db.query(`INSERT INTO user_roles (user_id, role_id) SELECT u.id, r.id FROM users u, roles r WHERE u.email=$1 AND r.name='owner' ON CONFLICT DO NOTHING`, [email]);
console.log(`admin ${email} ready; enrol MFA at first login`);
await db.end();
