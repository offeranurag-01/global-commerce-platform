#!/usr/bin/env node
/**
 * Owner 19 Dec 2026 ("All emails should go with info@buysense"): queue one email the owner asked for, sent from info@buysense.online
 * by the site mailer within the hour (A36). For one-to-one emails only (a named contact the owner gave, with optional cc), never lists.
 * Usage: node scripts/send-owner-email.mjs --to a@x.com [--cc "b@y.com,c@z.com"] --subject "..." --body-file body.txt [--priority reply|deal|normal|bulk] [--dry-run]
 *    or: node scripts/send-owner-email.mjs --batch-file emails.json [--dry-run]   (25 Dec 2026: a JSON list of up to 25 emails,
 *        each { to, cc?, subject, body, priority? }, queued in one run to save Actions minutes; same checks and limits as one email)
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
  // Owner 31 Dec 2026: emails show "Team BuySense"; press, talks and partner emails may give the owner's name here.
  const sn = String(a.sender_name ?? '').replace(/\s+/g, ' ').trim();
  if (sn && (sn.length > 60 || !/^[\p{L}\p{M} .,'&-]+$/u.test(sn))) return { error: 'sender_name: up to 60 letters, spaces and . , \' & - only' };
  return { mail: { to, cc, subject, body, priority, sender_name: sn || null } };
}

export const BATCH_MAX = 25;
/** A batch: every email checked first; nothing is queued if any one is wrong. Returns { error } or { mails }. */
export function ownerEmailBatch(list) {
  if (!Array.isArray(list) || !list.length) return { error: 'batch must be a JSON list of emails' };
  if (list.length > BATCH_MAX) return { error: `batch: at most ${BATCH_MAX} emails per run` };
  const mails = [];
  for (const [i, a] of list.entries()) {
    const r = ownerEmail({ ...a, cc: Array.isArray(a?.cc) ? a.cc.join(',') : a?.cc });
    if (r.error) return { error: `email ${i + 1}: ${r.error}` };
    mails.push(r.mail);
  }
  const seen = new Set();
  for (const [i, m] of mails.entries()) { const k = `${m.to}|${m.subject}`; if (seen.has(k)) return { error: `email ${i + 1}: same address and subject twice in one batch` }; seen.add(k); }
  return { mails };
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
  let mails;
  if (a.batch || a['batch-file']) {
    let list;
    try { list = JSON.parse(a['batch-file'] ? readFileSync(String(a['batch-file']), 'utf8') : String(a.batch)); } catch { throw new Error('batch must be valid JSON'); }
    // An email without its own priority takes the run's priority (bulk for invitation batches).
    const r = ownerEmailBatch(Array.isArray(list) ? list.map((m) => ({ priority: a.priority, sender_name: a.sender_name, ...m })) : list);
    if (r.error) throw new Error(r.error);
    mails = r.mails;
  } else {
    if (a.body && a['event-file']) a.body = String(a.body).replace(/\\n/g, '\n');
    if (a['body-file']) a.body = readFileSync(String(a['body-file']), 'utf8');
    const { error, mail } = ownerEmail(a);
    if (error) throw new Error(error);
    mails = [mail];
  }
  if (a['dry-run'] || !process.env.DATABASE_URL) {
    console.log(JSON.stringify({ dryRun: true, ok: true, emails: mails.length, cc: mails.reduce((n, m) => n + m.cc.length, 0), bodyChars: mails.reduce((n, m) => n + m.body.length, 0) }));
    return;
  }
  const pg = createRequire(process.env.DEPS_DIR ? `${process.env.DEPS_DIR.replace(/\/$/, '')}/` : import.meta.url)('pg');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const queued = []; let optedOut = 0;
    for (const mail of mails) {
      if ((await c.query(`SELECT 1 FROM outreach_suppressions WHERE email=$1`, [mail.to])).rowCount) { optedOut++; continue; }
      const r = await c.query(`INSERT INTO owner_outbox (to_email, cc, subject, body, requested_by, priority, from_name) VALUES ($1,$2,$3,$4,'owner via workflow',$5,$6) RETURNING id`, [mail.to, mail.cc, mail.subject, mail.body, mail.priority, mail.sender_name]);
      await c.query(`INSERT INTO audit_logs (actor, action, subject_type, subject_id, data) VALUES ('workflow','owner_email_queued','owner_outbox',$1,$2)`,
        [r.rows[0].id, JSON.stringify({ to: mail.to, cc: mail.cc, subject: mail.subject, batch: mails.length > 1 })]);
      queued.push({ id: r.rows[0].id, cc: mail.cc.length });
    }
    if (mails.length === 1 && optedOut) throw new Error('this address opted out earlier; not sending');
    await c.query('COMMIT');
    // Only queue ids and counts: the run log of a public repository must never show addresses, subjects or bodies.
    const note = 'sent from info@ by the site mailer within the hour; details in Admin > Owner outbox';
    console.log(JSON.stringify(mails.length === 1 ? { queued: queued[0].id, cc: queued[0].cc, note } : { queued: queued.map((q) => q.id), emails: queued.length, optedOut, note }));
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); await db.end(); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
