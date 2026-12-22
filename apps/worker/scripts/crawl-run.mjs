/**
 * Company contact crawler for GitHub Actions (22 Dec 2026, owner floor: at least 1,000 fresh published addresses a day;
 * the hourly A37 run on Hostinger gets through only ~90 sites an hour inside its 150-second request).
 *
 * Same rules as A37's crawler (apps/worker/src/handlers/company-crawler.ts): each company's OWN site only, robots.txt
 * respected, one page a second per site, role addresses only, MX checked, "do not harvest" sites skipped.
 *
 * Kind to the database (Neon compute hours): it claims a batch in ONE query, crawls without touching the database,
 * then writes the results at the end. Claimed rows are skipped by A37 for 2 hours; unfinished ones return to the queue.
 *
 * Env: DATABASE_URL. Args: --max N (companies, default 4000) --minutes M (crawl time, default 45) --concurrency C (default 40).
 */
import pg from 'pg';
import { crawlCompany, saveCrawlResult } from '../dist/handlers/company-crawler.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const max = arg('max', 4000), minutes = arg('minutes', 45), concurrency = arg('concurrency', 40);
if (!process.env.DATABASE_URL) { console.log('DATABASE_URL not set; skipping'); process.exit(0); }
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4, ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false } });

const rows = (await db.query(`UPDATE company_candidates c SET checked_at=now() FROM (
    SELECT id FROM (SELECT c.id, row_number() OVER (PARTITION BY c.source, c.role
        ORDER BY (c.role = 'supplier' OR c.country_code = ANY('{US,GB,CA,AU,AE,SG}')) DESC, c.created_at) turn
      FROM company_candidates c WHERE c.status='queued' AND (c.checked_at IS NULL OR c.checked_at < now() - interval '2 hours')
        AND NOT EXISTS (SELECT 1 FROM buyer_prospects b WHERE b.host=c.host) AND NOT EXISTS (SELECT 1 FROM partner_prospects p WHERE p.host=c.host)) q
    ORDER BY turn, id LIMIT $1) pick
  WHERE c.id = pick.id AND c.status='queued' AND (c.checked_at IS NULL OR c.checked_at < now() - interval '2 hours') RETURNING c.*`, [max])).rows;
console.log(`claimed ${rows.length} companies`);
await db.end(); // nothing touches the database while crawling

const started = Date.now(); const results = []; let next = 0;
await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, rows.length)) }, async () => {
  while (next < rows.length && Date.now() - started < minutes * 60_000) {
    const c = rows[next++];
    try { results.push([c, await crawlCompany(c.website)]); } catch (e) { results.push([c, { status: 'error', note: String(e?.message ?? e).slice(0, 120) }]); }
  }
}));

const out = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4, ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false } });
let found = 0, buyers = 0, suppliers = 0;
for (const [c, r] of results) {
  const saved = await saveCrawlResult(out, c, r);
  if (r.status === 'found') found++;
  if (saved === 'buyer') buyers++; else if (saved === 'supplier') suppliers++;
}
// Rows not reached in time go straight back to the queue.
const done = new Set(results.map(([c]) => c.id));
const left = rows.filter((c) => !done.has(c.id)).map((c) => c.id);
if (left.length) await out.query(`UPDATE company_candidates SET checked_at=NULL WHERE id = ANY($1::bigint[]) AND status='queued'`, [left]);
await out.query(`INSERT INTO agent_logs (agent_code, level, message, data) VALUES ('A37','info','company crawl (GitHub Actions)', $1)`,
  [JSON.stringify({ crawled: results.length, found, buyers, suppliers, returned: left.length })]).catch((e) => console.log('log row skipped:', e.message));
await out.end();
console.log(JSON.stringify({ crawled: results.length, found, buyers, suppliers, returned: left.length }));
