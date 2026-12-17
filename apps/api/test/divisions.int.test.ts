import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

// BuySense divisions Phase 1 (owner 17 Dec 2026): early access, RFQ, quote analysis, budget planner, cheaper alternatives.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
process.env.FORM_RATE_LIMIT_PER_MINUTE = '1000';

const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
let db: pg.Pool; let app: any; let http: any;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
  const add = async (slug: string, title: string, price: number, shipping: number | null = null, currency = 'USD') => {
    const id = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status) VALUES ($1,$2,'physical',$3,'active') RETURNING id`, [slug, title, cat])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, status, availability, source_merchant, source_product_id)
      VALUES ($1,'affiliate','US',$4,$2,$3,'active','in_stock','store-a',$5)`, [id, price, shipping, currency, slug]);
  };
  await add('pro-laptop-15', 'Pro Laptop 15 inch', 1200);
  await add('budget-laptop-15', 'Budget Laptop 15 inch', 450, 10);
  await add('mid-laptop-14', 'Mid Laptop 14 inch', 700);
  await add('euro-laptop', 'Euro Laptop 15 inch', 300, 0, 'EUR');
  await add('wireless-mouse', 'Wireless Mouse', 20, 5);
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('divisions Phase 1', () => {
  it('early access: validates, stores once per feature, honeypot rejected', async () => {
    await request(http).post('/divisions/early-access').send({ division: 'nope', email: 'a@example.test' }).expect(400);
    await request(http).post('/divisions/early-access').send({ division: 'business', feature: 'group', email: 'a@example.test', website: 'bot' }).expect(400);
    await request(http).post('/divisions/early-access').send({ division: 'business', feature: 'group', email: 'a@example.test', company: 'Acme' }).expect(201);
    await request(http).post('/divisions/early-access').send({ division: 'business', feature: 'group', email: 'a@example.test', note: 'office chairs' }).expect(201);
    const rows = (await db.query(`SELECT company, note FROM division_waitlist WHERE division='business' AND feature='group'`)).rows;
    expect(rows).toEqual([{ company: 'Acme', note: 'office chairs' }]);
  });

  it('cheaper alternatives: same category, same currency, cheaper only, with the saving', async () => {
    const r = await request(http).get('/catalog/products/pro-laptop-15/alternatives').expect(200);
    const slugs = r.body.results.map((x: any) => x.slug);
    expect(slugs).toEqual(expect.arrayContaining(['budget-laptop-15', 'mid-laptop-14']));
    expect(slugs).not.toContain('euro-laptop');
    expect(slugs).not.toContain('pro-laptop-15');
    expect(r.body.results.find((x: any) => x.slug === 'budget-laptop-15').saving).toBe(750);
    expect((await request(http).get('/catalog/products/budget-laptop-15/alternatives').expect(200)).body.results).toEqual([]);
    await request(http).get('/catalog/products/missing/alternatives').expect(404);
  });

  it('budget planner: real cheapest offers incl. shipping, in priority order; missing items logged for A62', async () => {
    const r = await request(http).post('/ai/budget-plan').send({ budget: 470, currency: 'USD', country: 'US', items: ['laptop 15 inch', 'wireless mouse', 'unicorn saddle'] }).expect(200);
    expect(r.body.chosen.map((c: any) => c.option.slug)).toEqual(['budget-laptop-15']);
    expect(r.body.overBudget.map((c: any) => c.need)).toEqual(['wireless mouse']); // 460 + 25 > 470
    expect(r.body.notFound).toEqual(['unicorn saddle']);
    expect(r.body).toMatchObject({ total: 460, remaining: 10, currency: 'USD' });
    expect((await db.query(`SELECT results FROM search_history WHERE query='unicorn saddle'`)).rows[0].results).toBe(0);
    await request(http).post('/ai/budget-plan').send({ budget: 100, currency: 'USD', items: [] }).expect(400);
  });

  it('quote analysis refuses honestly without AI set up', async () => {
    const saved = process.env.LLM_API_KEY; delete process.env.LLM_API_KEY;
    try {
      await request(http).post('/rfq/analyse').send({ quotes: [{ text: 'only one quote here' }] }).expect(400);
      await request(http).post('/rfq/analyse').send({ quotes: [{ text: '100 chairs at $40 each' }, { text: '100 chairs at $38 each plus $300 shipping' }] }).expect(503);
    } finally { if (saved) process.env.LLM_API_KEY = saved; }
  });

  it('RFQ: business request with double opt-in, copied to the support inbox for A41, shown in admin summary', async () => {
    const body = { email: 'buyer@biz.test', company: 'Acme Ltd', product: 'ergonomic office chair', quantity: 25, maxUnitPrice: 150, currency: 'USD', neededBy: '2027-01-31', country: 'US' };
    await request(http).post('/rfq').send({ ...body, quantity: 0 }).expect(400);
    await request(http).post('/rfq').send(body).expect(503); // no email set up: honest refusal
    const sent: any[] = [];
    setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
    process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
    try {
      const r = await request(http).post('/rfq').send(body).expect(201);
      const q = (await db.query(`SELECT kind, quantity, company, active, confirm_token FROM shopping_requests WHERE id=$1`, [r.body.id])).rows[0];
      expect(q).toMatchObject({ kind: 'business', quantity: 25, company: 'Acme Ltd', active: false });
      expect(sent[0].text).toContain(`/api/requests/confirm?token=${q.confirm_token}`);
      expect(sent[0].text).toMatch(/never buy or accept a quote/);
      const e = (await db.query(`SELECT subject FROM customer_enquiries WHERE email='buyer@biz.test'`)).rows[0];
      expect(e.subject).toBe('RFQ: 25 × ergonomic office chair');
      expect((await db.query(`SELECT 1 FROM agent_tasks WHERE agent_code='A41' AND created_by='api'`)).rowCount).toBeGreaterThan(0);
    } finally { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; }
    await request(http).get('/admin/divisions/summary').expect(401);
  });
});
