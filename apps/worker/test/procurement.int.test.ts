/** Procurement Phase A (owner mandate 17 Dec 2026): BuySense quotes on RFQs, experiments, daily report items. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';
import { procurementReport, saveProspects, gmvTotals, gmvCheckpointLine } from '../src/handlers/procurement.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, DEFAULT_MARKET: 'US', LLM_API_KEY: 'sk-test', LLM_PROVIDER: 'anthropic' };
let db: pg.Pool;
const run = (code: string) => processJob(db, env, { id: `p-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  const cat = (await db.query(`SELECT id FROM categories WHERE parent_id IS NULL ORDER BY slug LIMIT 1`)).rows[0].id;
  const add = async (slug: string, price: number, cost: number | null, model = 'dropship') => {
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$2,'physical','active',$3) RETURNING id`, [slug, slug.replace(/-/g, ' '), cat])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, cost_breakdown)
      VALUES ($1,$2,'US','USD',$3,'active','in_stock','CJ',$4,$5)`, [p, model, price, slug, cost == null ? null : JSON.stringify({ fixed: { supplierCost: cost, shipping: 4 } })]);
  };
  await add('office-chair-mesh', 120, 70);        // margin 46/unit: quoted
  await add('office-chair-cheap-loss', 50, 60);   // cost above price: never quoted
  await add('office-chair-unknown-cost', 90, null); // unknown cost: never quoted
  await add('office-chair-affiliate', 80, 10, 'affiliate'); // not ours to quote
  await add('office-chair-luxury', 400, 200);     // above buyer's max unit price
  await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, company, active, confirmed_at)
    VALUES ('buyer@biz.test','ergonomic office chair','office chair',150,'USD','US','c1','s1','business',10,'Acme',true,now())`);
});
afterAll(async () => { await db?.end(); });

describe('procurement Phase A', () => {
  it('A40 drafts a BuySense quote only from own offers with a known, positive margin under the buyer max, and asks the owner', async () => {
    const r = await run('A40');
    expect(r).toMatchObject({ businessQuotesDrafted: 1, businessRfqsChecked: 1 });
    const q = (await db.query(`SELECT q.quantity, q.unit_price::float unit_price, q.unit_cost::float unit_cost, q.total::float total, q.margin::float margin, q.status, p.slug
      FROM business_quotes q JOIN products p ON p.id=q.product_id`)).rows;
    expect(q).toEqual([{ quantity: 10, unit_price: 120, unit_cost: 74, total: 1200, margin: 460, status: 'draft', slug: 'office-chair-mesh' }]);
    const oa = (await db.query(`SELECT kind, title FROM owner_actions WHERE created_by='A40' AND service='business_quotes'`)).rows;
    expect(oa).toHaveLength(1); expect(oa[0].kind).toBe('authorisation');
    expect((await run('A40')).businessQuotesDrafted).toBe(0); // idempotent
    expect((await db.query(`SELECT count(*)::int n FROM email_log WHERE kind='business_quote'`)).rows[0].n).toBe(0); // nothing emailed before approval
  });

  it('A61 measures the seeded experiments from real rows and asks for a decision once one ends', async () => {
    await db.query(`INSERT INTO division_waitlist (division, feature, email) VALUES ('api','general','dev@x.test'),('business','group','a@x.test')`);
    const r = await run('A61');
    expect(r.experiments).toMatchObject({ measured: 3, awaitingDecision: 0 });
    expect((await db.query(`SELECT result::float r FROM experiments WHERE metric='early_access_signups'`)).rows[0].r).toBe(2);
    expect((await db.query(`SELECT result::float r FROM experiments WHERE metric='rfq_confirmed'`)).rows[0].r).toBe(1);
    await db.query(`UPDATE experiments SET starts_on=current_date - 8, ends_on=current_date - 2 WHERE metric='early_access_signups'`);
    expect((await run('A61')).experiments.awaitingDecision).toBe(1);
    expect((await db.query(`SELECT title FROM owner_actions WHERE service='experiments'`)).rows[0].title).toMatch(/Experiment ended/);
  });

  it('daily report lists the owner\'s 10 items from real rows; prospects are never counted as approved partners', async () => {
    await saveProspects(db, 'A16', [{ kind: 'affiliate_programme', name: 'Shop X', website: 'https://ui.awin.com/merchant-profile/1', key: 'Awin:1', network: 'Awin', networkId: '1' },
      { kind: 'affiliate_programme', name: 'Shop Y', website: 'https://ui.awin.com/merchant-profile/2', key: 'Awin:2' }, { kind: 'distributor', name: 'Bad', website: 'http://insecure.example' }]);
    const from = new Date(Date.now() - 86_400_000), to = new Date(Date.now() + 60_000);
    const { lines, data } = await procurementReport(db, { from, to });
    expect(data).toMatchObject({ programmesDiscovered: 2, suppliersDiscovered: 0, approvedPartnersTotal: 0, rfqs: 1, businessCustomers: 1, quotesDrafted: 1, quotesAwaitingOwner: 1, earlyAccess: 2 });
    expect(lines).toHaveLength(17);
    expect(lines[16]).toMatch(/^  14. Buyer leads by proof of need .*asked now: 0 found.*won a contract: .*general companies: /);
    expect(lines[14]).toMatch(/Search breadth \(all trades\): new buyers yesterday came from \d+ industries and named \d+ different items; new suppliers named \d+ different items\. Fresh published addresses found: \d+ \(owner floor: at least 1,000 a day, BELOW FLOOR\)\./);
    expect(lines[13]).toMatch(/Contact pipeline: crawled \d+ companies yesterday.*Buyers contacted yesterday \d+; \d+ buyer addresses waiting \(STARVED/);
    expect(lines[12]).toMatch(/GMV vs checkpoint: \d{4}-\d{2} so far USD 0\./);
    expect(lines[11]).toMatch(/GMV, orders placed through BuySense \(NOT revenue.*yesterday 0; last 365 days 0/);
    expect(lines.join('\n')).toContain('prospects, not partners');
    expect(lines.join('\n')).toContain('0 paid orders');
  });

  it('GMV counts paid shop orders and RFQ orders confirmed by PO/invoice/supplier, net of refunds, never synthetic, cancelled or unpaid ones (owner $1B GMV goal)', async () => {
    const from = new Date(Date.now() - 86_400_000), to = new Date(Date.now() + 60_000);
    const ord = async (total: number, status: string, synthetic = false, paid = true) => (await db.query(`INSERT INTO orders (idempotency_key, email, country_code, currency_code, subtotal, total, status, paid_at, is_synthetic)
      VALUES ($1,'g@x.test','US','USD',$2,$2,$3,$4,$5) RETURNING id`, [`G-${Math.random()}`, total, status, paid ? new Date() : null, synthetic])).rows[0].id;
    const o1 = await ord(100, 'paid'); await ord(50, 'refunded'); await ord(70, 'paid', true); await ord(30, 'created', false, false);
    await db.query(`INSERT INTO refunds (order_id, amount, currency_code, status, requested_by) VALUES ($1, 20, 'USD', 'processed', 'test')`, [o1]);
    const req = (await db.query(`SELECT id FROM shopping_requests LIMIT 1`)).rows[0].id;
    const sup = async (e: string) => { const u = (await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,'x',false) RETURNING id`, [e])).rows[0].id;
      return (await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, status) VALUES ($1,'S','US','C','verified') RETURNING id`, [u])).rows[0].id; };
    const q = (s: string, paid: boolean, extra = '') => db.query(`INSERT INTO rfq_quotes (request_id, supplier_id, unit_price, quantity, currency_code, shipping, tax, fees, lead_days, valid_until, status, order_confirmed_at, gmv_evidence, gmv_evidence_ref, refunded_amount${extra ? ', is_synthetic' : ''})
      VALUES ($1,$2,10,100,'USD',50,0,0,5,current_date + 7,'accepted',$3,$4,$5,100${extra ? ', true' : ''})`, [req, s, paid ? new Date() : null, paid ? 'purchase_order' : null, paid ? 'PO-1' : null]);
    await q(await sup('g1@s.test'), true); await q(await sup('g2@s.test'), false); await q(await sup('g3@s.test'), true, 'syn');
    expect(await gmvTotals(db, from, to)).toEqual([{ currency: 'USD', shop: 80, rfq: 950, total: 1030 }]);
  });

  it('A61 raises the 30-day pricing review once, with real numbers, and changes no price (owner pricing plan)', async () => {
    await db.query(`DELETE FROM system_settings WHERE key='pricing_review'`);
    const r = await run('A61');
    expect(r.pricing).toEqual({ due: true });
    const a = (await db.query(`SELECT title, reason FROM owner_actions WHERE service='pricing'`)).rows;
    expect(a).toHaveLength(1);
    expect(a[0].reason).toMatch(/Paid plans live: none \(all paid plans still planned, nothing charged\)/);
    expect(a[0].reason).toMatch(/API calls last 30 days: 0/);
    expect((await run('A61')).pricing).toEqual({ due: false });
    expect((await db.query(`SELECT count(*)::int n FROM system_settings WHERE key='pricing_live'`)).rows[0].n).toBe(0);
  });
  it('GMV vs checkpoint uses the owner-approved monthly checkpoints', () => {
    expect(gmvCheckpointLine('2027-01', [{ currency: 'USD', shop: 2500, rfq: 0, total: 2500 }])).toContain('Checkpoint for 2027-01: USD 300,000 a month; 0.8% reached.');
    expect(gmvCheckpointLine('2027-06', [])).toContain('USD 5,000,000–10,000,000 a month; 0.0% reached');
    expect(gmvCheckpointLine('2026-12', [{ currency: 'INR', shop: 500, rfq: 0, total: 500 }])).toBe('  12. GMV vs checkpoint: 2026-12 so far USD 0 (plus INR 500, not converted). No checkpoint this month; the first is 2027-01 at USD 300,000.');
  });
});
