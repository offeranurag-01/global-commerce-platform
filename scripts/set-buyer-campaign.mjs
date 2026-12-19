#!/usr/bin/env node
/**
 * Daily tactics without the admin browser (19 Dec 2026): add or replace ONE buyer email campaign in
 * system_settings.buyer_campaigns, with the same rules as PUT /api/admin/procurement/buyer-campaigns
 * (countries must already be buyer-outreach countries, so no EU; no links; at most 6 campaigns). A campaign only changes the
 * subject and opening of first emails inside the existing daily cap, ramp, opt-out and suppression rules. Audited.
 * Usage: node scripts/set-buyer-campaign.mjs --id q1-office-it-refresh --from 2026-12-21 --to 2027-01-04 --countries US,GB
 *        --segments "seg one|seg two" --subject "..." --lead "..." [--remove] [--dry-run]
 */
import { createRequire } from 'node:module';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Returns { error } or { campaign }. `allowed` = buyer outreach countries. */
export function campaignFrom(a, allowed) {
  const id = String(a.id ?? '').trim();
  if (!/^[a-z0-9-]{3,40}$/.test(id)) return { error: 'id must be 3-40 lowercase letters, digits or dashes' };
  const from = String(a.from ?? ''), to = String(a.to ?? '');
  if (!DAY.test(from) || !DAY.test(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return { error: 'from and to must be dates like 2026-12-21' };
  if (from > to) return { error: 'from must be on or before to' };
  const countries = [...new Set(String(a.countries ?? '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean))];
  if (!countries.length || countries.length > 10 || countries.some((c) => !/^[A-Z]{2}$/.test(c))) return { error: 'countries: 1-10 two-letter codes, comma separated' };
  const bad = countries.filter((c) => !allowed.includes(c));
  if (bad.length) return { error: `${bad.join(', ')} not in the buyer outreach countries (${allowed.join(', ')})` };
  const segments = String(a.segments ?? '').split('|').map((s) => s.trim()).filter(Boolean);
  if (!segments.length || segments.length > 6 || segments.some((s) => s.length < 3 || s.length > 80)) return { error: 'segments: 1-6, separated by |, each 3-80 characters' };
  const subject = String(a.subject ?? '').trim(), lead = String(a.lead ?? '').trim();
  if (subject.length < 5 || subject.length > 80) return { error: 'subject must be 5-80 characters' };
  if (lead.length < 40 || lead.length > 700) return { error: 'lead must be 40-700 characters' };
  if (/https?:\/\//i.test(subject + lead)) return { error: 'no links in campaign text: the email already links to the RFQ page' };
  return { campaign: { id, from, to, countries, segments, subject, lead } };
}
/** New campaign list: replaces a campaign with the same id, keeps the others; max 6. */
export function mergeCampaigns(list, c) {
  const next = [...list.filter((x) => x.id !== c.id), c];
  if (next.length > 6) return { error: 'already 6 campaigns: remove one first (--remove --id ...)' };
  return { list: next };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  return o;
}

async function main() {
  const a = args(process.argv.slice(2));
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const pg = createRequire(process.env.DEPS_DIR ? `${process.env.DEPS_DIR.replace(/\/$/, '')}/` : import.meta.url)('pg');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const allowed = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0]?.value?.countries ?? [];
    const list = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_campaigns'`)).rows[0]?.value ?? [];
    let next;
    if (a.remove) next = list.filter((x) => x.id !== String(a.id ?? ''));
    else {
      const { error, campaign } = campaignFrom(a, allowed);
      if (error) throw new Error(error);
      const m = mergeCampaigns(list, campaign);
      if (m.error) throw new Error(m.error);
      next = m.list;
    }
    if (a['dry-run']) { console.log(JSON.stringify({ dryRun: true, campaigns: next }, null, 1)); return; }
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('buyer_campaigns', $1::jsonb)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(next)]);
    await db.query(`INSERT INTO audit_logs (actor, action, subject_type, subject_id, data) VALUES ('workflow','buyer_campaigns_set','system_settings','buyer_campaigns',$1)`,
      [JSON.stringify({ ids: next.map((c) => c.id), changed: String(a.id ?? ''), removed: !!a.remove, via: 'github workflow' })]);
    console.log(JSON.stringify({ ok: true, campaigns: next.map((c) => `${c.id} ${c.from}..${c.to} ${(c.countries ?? []).join(',')}`) }));
  } finally { await db.end(); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
