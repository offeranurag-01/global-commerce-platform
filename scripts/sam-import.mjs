#!/usr/bin/env node
/**
 * Monthly import of US companies from the SAM.gov PUBLIC entity extract (owner 18 Dec 2026: more free, allowed ways to find
 * suppliers). SAM public data is released under FOIA; we keep only what the crawler needs: legal name, the company's own
 * website (Entity URL), state, and NAICS codes. Emails are NOT in the public extract: the crawler reads them later from the
 * company's own contact page (robots.txt respected, role addresses only), exactly as for Wikidata companies.
 *
 * Usage: unzip -p SAM_PUBLIC_MONTHLY_V2_*.ZIP | DATABASE_URL=... node scripts/sam-import.mjs [--max 30000] [--dry-run]
 * Input: pipe-delimited records (layout "SAM Entity Management Public V2"), BOF/EOF lines skipped.
 * Columns used (1-based): 1 UEI, 6 extract code (A = active), 12 legal name, 13 DBA, 19 state, 22 country, 27 entity URL,
 * 33 primary NAICS, 35 NAICS string (codes separated by ~).
 */
import { createInterface } from 'node:readline';
import { createRequire } from 'node:module';

/**
 * NAICS → our supplier/buyer role and segment. Manufacturing (31-33) and wholesale (42) are suppliers; retail (44-45),
 * restaurants (packaging), IT services (hardware) and builders (MRO) are buyers. 21 Dec 2026: the first import took 30,000
 * suppliers and no buyers, so the owner saw 30,000 companies but only ~22 buyer emails; `--role buyer` imports buyers only.
 */
export function classifyNaics(code) {
  const n = String(code ?? '').trim();
  if (!/^\d{6}$/.test(n)) return null;
  // Owner 22 Dec 13:46 UTC: all trades except hazardous ones (same codes as EXCLUDED_NAICS in packages/core/src/trade-sectors.ts).
  if (/^(332992|332993|332994|336992|325920|3122|424940|459991)/.test(n)) return null;
  if (/^(3221|3222|32611|32616)/.test(n)) return { role: 'supplier', segment: 'packaging buyers' };
  if (/^(313|314|315|316)/.test(n)) return { role: 'supplier', segment: 'textiles and apparel brands' };
  if (/^(3341|3342|3344|3346|4234)/.test(n)) return { role: 'supplier', segment: 'electronics components buyers' };
  if (/^(3343|3345)/.test(n)) return { role: 'supplier', segment: 'IT hardware buyers' };
  if (/^(335|42361|42369|238210)/.test(n)) return { role: 'supplier', segment: 'solar and electrical contractors and distributors' };
  if (/^(332|333|4238|4237)/.test(n)) return { role: 'supplier', segment: 'MRO and industrial supplies buyers' };
  if (/^(337|3399|4232|4239|4241|4243)/.test(n)) return { role: 'supplier', segment: 'home and gift retailers' };
  if (/^(31|32|33)/.test(n)) return { role: 'supplier', segment: 'general manufacturing' };
  if (/^42/.test(n)) return { role: 'supplier', segment: 'general manufacturing' };
  if (/^(442|443|444|449|455|459)/.test(n)) return { role: 'buyer', segment: 'home and gift retailers' };
  if (/^445/.test(n)) return { role: 'buyer', segment: 'grocery and natural food retailers' };
  if (/^456/.test(n)) return { role: 'buyer', segment: 'health and natural products retailers' };
  if (/^458/.test(n)) return { role: 'buyer', segment: 'textiles and apparel brands' };
  if (/^722/.test(n)) return { role: 'buyer', segment: 'packaging buyers' }; // restaurants and cafes: cups, boxes, paper packaging
  if (/^5415/.test(n)) return { role: 'buyer', segment: 'IT hardware buyers' };
  if (/^(236|237)/.test(n)) return { role: 'buyer', segment: 'MRO and industrial supplies buyers' };
  // 21 Dec (owner: no fixed products or services): every other private business is a possible buyer, by sector.
  // Government (92) and schools (61) are left out; so are management consultancies we can't sell to (5416).
  const SECTORS = { 11: 'agriculture', 21: 'mining and quarrying', 22: 'utilities', 23: 'construction', 48: 'transport and logistics', 49: 'transport and logistics',
    51: 'media and telecom', 52: 'finance and insurance', 53: 'real estate', 54: 'professional services', 56: 'facility and support services',
    62: 'healthcare', 71: 'arts and recreation', 72: 'hotels and food service', 81: 'repair and personal services' };
  const sector = SECTORS[Number(n.slice(0, 2))];
  if (sector && !/^5416/.test(n)) return { role: 'buyer', segment: sector };
  return null;
}

/** One extract line → a candidate, or null. */
export function parseSamLine(line) {
  if (!line || /^(BOF|EOF) /.test(line)) return null;
  const f = line.split('|');
  if (f.length < 35) return null;
  const [uei, code, legal, dba, state, country, url, primary, naicsString] = [f[0], f[5], f[11], f[12], f[18], f[21], f[26], f[32], f[34]];
  if (code !== 'A' || country !== 'USA' && country !== 'US') return null;
  const raw = String(url ?? '').trim();
  if (!raw || /^(n\/?a|none|-)$/i.test(raw)) return null;
  let host;
  try { host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return null; }
  if (!host.includes('.') || /\.(gov|mil|edu)$/.test(host) || /(^|\.)(facebook|linkedin|instagram|twitter|x|yelp|google|wixsite|godaddysites)\.com$/.test(host)) return null;
  const codes = [primary, ...String(naicsString ?? '').split('~').map((x) => x.replace(/[^0-9].*$/, ''))].filter(Boolean);
  if (/^(332992|332993|332994|336992|325920|3122|424940|459991)/.test(String(primary ?? '').trim())) return null; // excluded trade
  const cls = codes.map(classifyNaics).find(Boolean);
  if (!cls) return null;
  const name = (String(dba ?? '').trim() || String(legal ?? '').trim()).slice(0, 160);
  if (!name) return null;
  return { uei: String(uei).trim(), name, host, website: `https://${host}`, state: String(state ?? '').trim(), naics: String(primary ?? '').trim(), ...cls,
    // Category-matched suppliers first, then other manufacturers/wholesalers, then buyers.
    priority: cls.role === 'supplier' && cls.segment !== 'general manufacturing' ? 0 : cls.role === 'supplier' ? 1 : 2 };
}

async function main() {
  const args = process.argv.slice(2);
  const max = Number(args[args.indexOf('--max') + 1]) || 30000;
  const dry = args.includes('--dry-run');
  const role = args.includes('--role') ? args[args.indexOf('--role') + 1] : 'all';
  if (!['all', 'buyer', 'supplier'].includes(role)) throw new Error('--role must be all, buyer or supplier');
  const seen = new Set(); const rows = []; let scanned = 0;
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    scanned++;
    const c = parseSamLine(line);
    if (!c || seen.has(c.host) || (role !== 'all' && c.role !== role)) continue;
    seen.add(c.host); rows.push(c);
  }
  rows.sort((a, b) => a.priority - b.priority);
  const pick = rows.slice(0, max);
  const summary = { at: new Date().toISOString(), role, scanned, eligible: rows.length, picked: pick.length, inserted: 0,
    bySegment: Object.fromEntries([...pick.reduce((m, c) => m.set(c.segment, (m.get(c.segment) ?? 0) + 1), new Map())]) };
  // A run that reads nothing means the file layout changed (e.g. a zip inside the zip): fail loudly instead of recording zeros.
  if (!scanned) throw new Error('No extract rows read from stdin: check the file inside the SAM.gov download.');
  if (dry || !process.env.DATABASE_URL) { console.log(JSON.stringify({ ...summary, dryRun: true })); return; }
  // pg from the repo's node_modules, or from DEPS_DIR (the workflow installs only pg, not the whole workspace).
  const pg = createRequire(process.env.DEPS_DIR ? `${process.env.DEPS_DIR.replace(/\/$/, '')}/` : import.meta.url)('pg');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  try {
    for (let i = 0; i < pick.length; i += 500) {
      const batch = pick.slice(i, i + 500);
      const flat = batch.flatMap((c) => [c.uei, c.name, c.website, c.host, `NAICS ${c.naics}${c.state ? `, ${c.state}` : ''}`, c.role, c.segment]);
      const values = batch.map((_, j) => { const b = j * 7; return `('sam',$${b + 1},$${b + 2},$${b + 3},$${b + 4},'US',$${b + 5},$${b + 6},$${b + 7})`; });
      const r = await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
        VALUES ${values.join(',')} ON CONFLICT DO NOTHING`, flat);
      summary.inserted += r.rowCount ?? 0;
    }
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('sam_import', $1::jsonb)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(summary)]);
  } finally { await db.end(); }
  console.log(JSON.stringify(summary));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
