#!/usr/bin/env node
/**
 * Owner 19 Dec 2026 ("All emails should go with info@buysense"): queue one email the owner asked for, sent from info@buysense.online
 * by the site mailer within the hour (A36). For one-to-one emails only (a named contact the owner gave, with optional cc), never lists.
 * Usage: node scripts/send-owner-email.mjs --to a@x.com [--cc "b@y.com,c@z.com"] --subject "..." --body-file body.txt [--priority reply|deal|normal|bulk] [--dry-run]
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/;
/** Returns { error } or { mail }. */
export function ownerEmail(a) {
  const to = String(a.to ?? '').trim().toLowerCase();
  if (!EMAIL.test(to)) return { error: 'to must be one email address' };
  const cc = [...new Set(String(a.cc ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean))].filter((e) => e !== to);
  if (cc.length > 5 || cc.some((e) => !EMAIL.test(e))) return { error: 'cc: up to 5 email addresses, comma separated' };
  const subject = String(a.subject ?? '').trim();
  if (subject.length < 3 || subject.length > 200 || /[\r\n]/.test(subject)) return { error: 'subject must be 3-200 characters on one line' };
  const body = String(a.body ?? '').replace(/\r\n/g, '\n').trim();
  if (body.length < 20 || body.length > 8000) return { error: 'body must be 20-8000 characters' };
  const priority = String(a.priority ?? 'normal').trim().toLowerCase();
  if (!['reply', 'deal', 'normal', 'bulk'].includes(priority)) return { error: 'priority must be reply, deal, normal or bulk' };
  return { mail: { to, cc, subject, body, priority } };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  return o;
}

/** In GitHub Actions, inputs come from the event file, never from env or the command line, so they never appear in the public run log. */
function fromEvent(a) {
  if (!a['event-file']) return a;
  const inputs = JSON.parse(readFileSync(String(a['event-file']), 'utf8')).inputs ?? {};
  return { ...a, ...Object.fromEntries(Object.entries(inputs).filter(([, v]) => v !== '' && v != null)) };
}

async function main() {
  const a = fromEvent(args(process.argv.slice(2)));
  if (a.body && a['event-file']) a.body = String(a.body).replace(/\\n/g, '\n');
  if (a['body-file']) a.body = readFileSync(String(a['body-file']), 'utf8');
  const { error, mail } = ownerEmail(a);
  if (error) throw new Error(error);
  if (a['dry-run'] || !process.env.DATABASE_URL) { console.log(JSON.stringify({ dryRun: true, ok: true, cc: mail.cc.length, bodyChars: mail.body.length })); return; }
  const pg = createRequire(process.env.DEPS_DIR ? `${process.env.DEPS_DIR.replace(/\/$/, '')}/` : import.meta.url)('pg');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    if ((await db.query(`SELECT 1 FROM outreach_suppressions WHERE email=$1`, [mail.to])).rowCount) throw new Error('this address opted out earlier; not sending');
    const r = await db.query(`INSERT INTO owner_outbox (to_email, cc, subject, body, requested_by, priority) VALUES ($1,$2,$3,$4,'owner via workflow',$5) RETURNING id`, [mail.to, mail.cc, mail.subject, mail.body, mail.priority]);
    await db.query(`INSERT INTO audit_logs (actor, action, subject_type, subject_id, data) VALUES ('workflow','owner_email_queued','owner_outbox',$1,$2)`,
      [r.rows[0].id, JSON.stringify({ to: mail.to, cc: mail.cc, subject: mail.subject })]);
    // Only the queue id: the run log of a public repository must never show addresses, subjects or bodies.
    console.log(JSON.stringify({ queued: r.rows[0].id, cc: mail.cc.length, note: 'sent from info@ by the site mailer within the hour; details in Admin > Owner outbox' }));
  } finally { await db.end(); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
