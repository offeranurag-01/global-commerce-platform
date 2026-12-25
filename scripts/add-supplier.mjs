#!/usr/bin/env node
/**
 * Owner-named supplier (owner 18 Dec 2026: "add MATEST Labs as supplier for testing of products").
 * Adds one company to partner_prospects so A37 sends the standard supplier invite (same caps, opt-out and suppression list).
 * Rules kept: the email must be published by the company itself (same domain as its website); no EU/EEA until a lawyer
 * confirms; a prospect is never shown as a partner (status 'prospect' until they register and accept the supplier terms).
 * Usage: node scripts/add-supplier.mjs --name "..." --website https://... --email x@domain --country US --kind other
 *        --categories "product testing and certification services" [--source-url https://...] [--dry-run]
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

export const EU = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO']);
export const KINDS = ['manufacturer', 'distributor', 'wholesaler', 'dropship', 'print_on_demand', 'digital', 'software', 'other'];

/** Returns { error } or { row } ready to insert. */
export function supplierRow(a) {
  const name = String(a.name ?? '').trim();
  if (name.length < 2 || name.length > 200) return { error: 'name is required' };
  let u; try { u = new URL(String(a.website ?? '').trim()); } catch { return { error: 'website must be a full https:// address' }; }
  if (u.protocol !== 'https:') return { error: 'website must start with https://' };
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const email = String(a.email ?? '').trim().toLowerCase();
  const m = /^[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})$/.exec(email);
  if (!m) return { error: 'email is not a valid address' };
  const domain = m[1];
  // Normally the address is on the company's own domain. Owner 19 Dec 2026 (Paper Arizona publishes only a Gmail address):
  // another address is allowed only with --source-url, a page on the company's own site, and main() checks it is shown there.
  const ownDomain = domain === host || domain.endsWith(`.${host}`) || host.endsWith(`.${domain}`);
  let pageCheck = false;
  if (!ownDomain) {
    let src; try { src = new URL(String(a['source-url'] ?? '')); } catch { return { error: `email is not on the company's own domain (${host}): give --source-url, the page on ${host} where it is published` }; }
    const sh = src.hostname.replace(/^www\./, '').toLowerCase();
    if (src.protocol !== 'https:' || !(sh === host || sh.endsWith(`.${host}`))) return { error: `source-url must be an https page on ${host}` };
    pageCheck = true;
  }
  const country = String(a.country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return { error: 'country must be a 2-letter code' };
  if (EU.has(country)) return { error: 'no outreach to EU/EEA companies until a lawyer confirms' };
  const kind = String(a.kind ?? 'other');
  if (!KINDS.includes(kind)) return { error: `kind must be one of ${KINDS.join(', ')}` };
  const categories = String(a.categories ?? '').split(',').map((c) => c.trim()).filter(Boolean).slice(0, 5);
  const sourceUrl = String(a['source-url'] ?? `https://${u.hostname}/`);
  return { row: { name, website: `https://${u.hostname}/`, host, email, country, kind, categories, sourceUrl, pageCheck } };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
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
  if (a.source_url && !a['source-url']) a['source-url'] = a.source_url;
  if (!a.kind) a.kind = 'other';
  const { error, row } = supplierRow(a);
  if (error) throw new Error(error);
  if (row.pageCheck) {
    // The address must really be published on that page of the company's own site (no guessing, no third-party listings).
    const res = await fetch(row.sourceUrl, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'BuySense supplier check' } });
    const finalHost = new URL(res.url).hostname.replace(/^www\./, '').toLowerCase();
    const html = res.ok ? (await res.text()).toLowerCase().replace(/&#64;|&#x40;/g, '@') : '';
    if (!(finalHost === row.host || finalHost.endsWith(`.${row.host}`)) || !html.includes(row.email)) throw new Error('the email address is not shown on the source page; not adding it');
  }
  if (a['dry-run'] || !process.env.DATABASE_URL) { console.log(JSON.stringify({ dryRun: true, ok: true })); return; }
  const pg = createRequire(process.env.DEPS_DIR ? `${process.env.DEPS_DIR.replace(/\/$/, '')}/` : import.meta.url)('pg');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    if ((await db.query(`SELECT 1 FROM outreach_suppressions WHERE email=$1`, [row.email])).rowCount) throw new Error('this address opted out earlier; not adding it');
    // Owner-named companies go to the front of the invite queue (created_at earlier than crawler finds); A37 still applies caps and opt-outs.
    const r = await db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, categories, source_url, discovered_by, contact_email, contact_source, contact_lookup_at, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'owner',$8,$7,now(), now() - interval '30 days')
      ON CONFLICT (host) DO UPDATE SET categories = (SELECT array_agg(DISTINCT c) FROM unnest(partner_prospects.categories || EXCLUDED.categories) c),
        contact_email = coalesce(partner_prospects.contact_email, EXCLUDED.contact_email), contact_source = coalesce(partner_prospects.contact_source, EXCLUDED.contact_source),
        created_at = CASE WHEN partner_prospects.status='prospect' THEN EXCLUDED.created_at ELSE partner_prospects.created_at END, updated_at = now()
      RETURNING id, status, contact_email, (xmax = 0) created`,
      [row.kind, row.name, row.website, row.host, row.country, row.categories, row.sourceUrl, row.email]);
    const p = r.rows[0];
    await db.query(`INSERT INTO audit_logs (actor, action, subject_type, subject_id, data) VALUES ('owner','supplier_prospect_added_by_owner','partner_prospect',$1,$2)`,
      [p.id, JSON.stringify({ name: row.name, host: row.host, email: row.email, via: 'github workflow' })]);
    console.log(JSON.stringify({ id: p.id, created: p.created, status: p.status, invite: p.status === 'prospect' ? 'queued for the next A37 run' : `not re-sent (status ${p.status})` }));
  } finally { await db.end(); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
