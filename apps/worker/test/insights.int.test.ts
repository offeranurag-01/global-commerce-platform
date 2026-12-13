/** A22, A27, A48, A50, A51 on real Postgres data. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, PAYPAL_CLIENT_ID: 'test-client' };
let db: pg.Pool;
const run = (code: string) => processJob(db, env, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

async function product(slug: string, cat: string, brand: string | null, price: number) {
  const b = brand ? (await db.query(`INSERT INTO brands (name, normalised_name) VALUES ($1,$2) ON CONFLICT (normalised_name) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [brand, brand.toLowerCase()])).rows[0].id : null;
  const id = (await db.query(`INSERT INTO products (slug, title, product_type, status, category_id, brand_id) VALUES ($1,$1,'physical','active',(SELECT id FROM categories WHERE slug=$2),$3) RETURNING id`, [slug, cat, b])).rows[0].id;
  await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id, tracked_url) VALUES ($1,'affiliate','GB','GBP',$2,'active','M',$3,'https://x.example/'||$3)`, [id, price, slug]);
  return id as string;
}

describe('A27 internal linking', () => {
  it('links products in the same category, brand first, never across categories', async () => {
    const cat = (await db.query(`SELECT slug FROM categories WHERE parent_id IS NOT NULL ORDER BY slug LIMIT 2`)).rows.map((r) => r.slug);
    const a = await product('mouse-a', cat[0], 'Acme', 20); const b = await product('mouse-b', cat[0], 'Acme', 40);
    const c = await product('mouse-c', cat[0], 'Other', 15); const d = await product('tv-d', cat[1], 'Acme', 300);
    const r = await run('A27');
    expect(r.productsWithLinks).toBe(3);
    const links = (await db.query(`SELECT related_id, reason FROM product_links WHERE product_id=$1 ORDER BY score DESC`, [a])).rows;
    expect(links[0]).toEqual({ related_id: b, reason: 'same_brand_category' });
    expect(links.map((l) => l.related_id)).toContain(c);
    expect(links.map((l) => l.related_id)).not.toContain(d);
    expect((await db.query(`SELECT reason FROM product_links WHERE product_id=$1 AND related_id=$2`, [b, c])).rows[0].reason).toBe('cheaper_alternative');
    await db.query(`UPDATE products SET status='suspended' WHERE id=$1`, [c]);
    await run('A27');
    expect((await db.query(`SELECT count(*)::int n FROM product_links WHERE related_id=$1 OR product_id=$1`, [c])).rows[0].n).toBe(0);
  });
});

describe('A48 payment reconciliation', () => {
  it('flags a paid order with no matching verified capture; accepts a backed one', async () => {
    const mk = async (key: string, total: number) => (await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, paid_at, provider_capture_id)
      VALUES ('b@example.test','US','USD',$2,$2,'paid',$1,now(),$1) RETURNING id`, [key, total])).rows[0].id;
    const good = await mk('k1', 25); const bad = await mk('k2', 30);
    await db.query(`INSERT INTO payment_events (provider_event_id, event_type, order_id, amount, currency_code, signature_verified, payload, processed_at) VALUES ('e1','CAPTURE_RESPONSE',$1,25,'USD',true,'{}',now())`, [good]);
    await db.query(`INSERT INTO payment_events (provider_event_id, event_type, order_id, amount, currency_code, signature_verified, payload, processed_at) VALUES ('e2','CAPTURE_RESPONSE',$1,3,'USD',true,'{}',now())`, [bad]);
    await db.query(`INSERT INTO payment_events (provider_event_id, event_type, signature_verified, payload) VALUES ('e3','PAYMENT.CAPTURE.COMPLETED',false,'{}')`);
    const r = await run('A48');
    expect(r).toMatchObject({ unbackedPaidOrders: 1, unverifiedEvents24h: 1 });
    expect(r.last30Days[0]).toMatchObject({ currency: 'USD', orders: 2, paid: 55 });
    const a = (await db.query(`SELECT urgency, kind FROM owner_actions WHERE dedupe_key=$1`, [`a48-unbacked-${bad}`])).rows[0];
    expect(a).toEqual({ urgency: 'critical', kind: 'risk' });
    expect((await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key=$1`, [`a48-unbacked-${good}`])).rowCount).toBe(0);
  });
});

describe('A22, A50, A51 analysis', () => {
  it('A22 reports EPC and higher-rate candidates without touching rankings', async () => {
    await db.query(`INSERT INTO affiliate_programmes (name, kind, status, commission_rate, categories) VALUES ('Live A','network','approved',0.03,'{electronics}'), ('Cand B','network','research_candidate',0.08,'{electronics}')`);
    const r = await run('A22');
    expect(r.programmes.find((p: any) => p.programme === 'Live A')).toMatchObject({ clicks90d: 0, epcApproved: null });
    expect(r.higherRateCandidates[0]).toMatchObject({ name: 'Cand B', rate: 0.08, current_best: 0.03 });
  });
  it('A50 lists zero-result searches and A51 measures the funnel honestly', async () => {
    await db.query(`INSERT INTO search_history (query, results) VALUES ('Standing Desk',0),('standing desk',0),('mouse',3)`);
    await db.query(`INSERT INTO analytics_events (event, session_id, source) VALUES ('page_view','s1','google'),('search','s1','google'),('page_view','s2',NULL)`);
    const bi = await run('A50');
    expect(bi.zeroResultSearches[0]).toEqual({ query: 'standing desk', n: 2 });
    const cv = await run('A51');
    expect(cv.sessions28d).toBe(2);
    expect(cv.bySource.find((s: any) => s.source === 'google')).toMatchObject({ sessions: 1, searched: 1 });
    expect(cv.experiments).toMatch(/^not started/);
  });
});
