import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';

// BuySense API v1 + MCP server (owner procurement mandate 17 Dec 2026, Phase C, D17).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';

const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
const { resetApiMinuteWindowsForTests } = await import('../dist/developer.controller.js');
let db: pg.Pool; let app: any; let http: any;
const sent: any[] = [];

async function account(email: string) {
  const id = (await db.query(`INSERT INTO users (email, password_hash, is_admin, email_verified_at) VALUES ($1,'x',false,now()) RETURNING id`, [email])).rows[0].id;
  const token = randomBytes(24).toString('base64url');
  await db.query(`INSERT INTO sessions (user_id, token_hash, kind, mfa_verified, expires_at) VALUES ($1,$2,'buyer',true, now() + interval '1 day')`, [id, createHash('sha256').update(token).digest('hex')]);
  return { Cookie: `bsid=${token}` };
}

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
  const add = async (slug: string, title: string, price: number, shipping: number | null, merchant: string, synthetic = false) => {
    const id = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, is_synthetic) VALUES ($1,$2,'physical',$3,'active',$4)
      ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title RETURNING id`, [slug, title, cat, synthetic])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, status, availability, source_merchant, source_product_id)
      VALUES ($1,'affiliate','US','USD',$2,$3,'active','in_stock',$4,$5)`, [id, price, shipping, merchant, `${slug}-${merchant}`]);
  };
  await add('pro-laptop-15', 'Pro Laptop 15 inch', 1200, 0, 'store-a');
  await add('pro-laptop-15', 'Pro Laptop 15 inch', 1150, 80, 'store-b');
  await add('budget-laptop-15', 'Budget Laptop 15 inch', 450, 10, 'store-a');
  await add('fake-laptop', 'Synthetic Laptop 15 inch', 1, 0, 'store-a', true);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
});
afterAll(async () => { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; await app?.close(); await db?.end(); });

describe('developer API keys', () => {
  it('create (shown once, hashed), max 3 active, revoke, usage metered; limits enforced', async () => {
    await request(http).post('/developer/keys').send({ name: 'x' }).expect(401);
    const dev = await account('dev@agent.test');
    const k = await request(http).post('/developer/keys').set(dev).send({ name: 'My agent' }).expect(201);
    expect(k.body.key).toMatch(/^bsk_live_/);
    expect((await db.query(`SELECT key_hash FROM api_keys`)).rows[0].key_hash).not.toContain(k.body.key);
    await request(http).post('/developer/keys').set(dev).send({ name: 'b' }).expect(201);
    await request(http).post('/developer/keys').set(dev).send({ name: 'c' }).expect(201);
    await request(http).post('/developer/keys').set(dev).send({ name: 'd' }).expect(403);
    const list = (await request(http).get('/developer/keys').set(dev).expect(200)).body;
    expect(list).toHaveLength(3);
    expect(JSON.stringify(list)).not.toContain(k.body.key);

    await request(http).get('/v1/products?q=laptop').expect(401);
    await request(http).get('/v1/products?q=laptop').set('Authorization', 'Bearer bsk_live_wrong').expect(401);
    const auth = { Authorization: `Bearer ${k.body.key}` };
    const s = await request(http).get('/v1/products?q=laptop&country=US').set(auth).expect(200);
    expect(s.headers['x-ratelimit-limit']).toBe('1000');
    expect(s.body.results.map((r: any) => r.slug)).toEqual(['budget-laptop-15', 'pro-laptop-15']); // equal relevance → cheaper first; synthetic excluded
    expect(s.body.results[1]).toMatchObject({ lowestPrice: 1150, offers: 2, soldBy: 'partner store', url: expect.stringContaining('/p/pro-laptop-15') });
    const p = (await request(http).get('/v1/products/pro-laptop-15').set('x-api-key', k.body.key).expect(200)).body;
    expect(p.offers.map((o: any) => o.total)).toEqual([1200, 1230]);
    // When to buy (purchasing intelligence): fresh test offers have under 14 days of prices, so the API says so instead of guessing.
    expect(p.buyTiming).toMatchObject({ verdict: 'not_enough_data', current: 1150, currency: 'USD', windowDays: 90 });
    await request(http).get('/v1/products/fake-laptop').set(auth).expect(404);
    const c = (await request(http).post('/v1/quotes/compare').set(auth).send({ quantity: 10, quotes: [
      { supplier: 'A', currency: 'USD', unitPrice: 100, quantity: 10, shipping: 50 }, { supplier: 'B', currency: 'USD', unitPrice: 95, quantity: 10, shipping: 200 }] }).expect(200)).body;
    expect(c.quotes[c.bestIndex].supplier).toBe('A');
    const u = (await request(http).get('/v1/usage').set(auth).expect(200)).body;
    expect(u).toMatchObject({ plan: 'free beta', dailyLimit: 1000, usedToday: 5 });

    // Daily limit and per-minute limit.
    await db.query(`UPDATE api_keys SET daily_limit=6 WHERE prefix=$1`, [k.body.prefix]);
    await request(http).get('/v1/usage').set(auth).expect(200);
    await request(http).get('/v1/usage').set(auth).expect(429);
    await db.query(`UPDATE api_keys SET daily_limit=1000, per_minute=2 WHERE prefix=$1`, [k.body.prefix]);
    resetApiMinuteWindowsForTests();
    await request(http).get('/v1/usage').set(auth).expect(200);
    await request(http).get('/v1/usage').set(auth).expect(200);
    await request(http).get('/v1/usage').set(auth).expect(429);
    await db.query(`UPDATE api_keys SET per_minute=60 WHERE prefix=$1`, [k.body.prefix]);
    resetApiMinuteWindowsForTests();

    // Revoke.
    await request(http).post(`/developer/keys/${list.find((x: any) => x.prefix === k.body.prefix).id}/revoke`).set(dev).expect(200);
    await request(http).get('/v1/usage').set(auth).expect(401);
    const other = await account('other@x.test');
    await request(http).post(`/developer/keys/${list[0].id}/revoke`).set(other).expect(404);
  });
});

describe('MCP server', () => {
  it('initialize, tools/list, tools/call (search, product, compare, rfq with email confirmation), errors', async () => {
    const dev = await account('mcp@agent.test');
    const key = (await request(http).post('/developer/keys').set(dev).send({ name: 'mcp' }).expect(201)).body.key;
    const auth = { Authorization: `Bearer ${key}` };
    const rpc = (method: string, params?: unknown, id: number | null = 1) => request(http).post('/mcp').set(auth).send({ jsonrpc: '2.0', method, params, ...(id === null ? {} : { id }) });

    const noKey = await request(http).post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'tools/list' }).expect(401);
    expect(noKey.headers['www-authenticate']).toBe('Bearer');
    await request(http).get('/mcp').expect(405);
    await request(http).post('/mcp').set(auth).send({ hello: 1 }).expect(400);

    const init = (await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }).expect(200)).body;
    expect(init.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'buysense' }, capabilities: { tools: {} } });
    expect((await rpc('initialize', { protocolVersion: '1999-01-01' })).body.result.protocolVersion).toBe('2025-06-18');
    await rpc('notifications/initialized', undefined, null).expect(202);
    const tools = (await rpc('tools/list')).body.result.tools.map((t: any) => t.name);
    expect(tools).toEqual(['search_products', 'get_product', 'compare_quotes', 'create_rfq', 'create_price_watch']);

    const s = (await rpc('tools/call', { name: 'search_products', arguments: { query: 'laptop', max_price: 500 } })).body.result;
    expect(s.isError).toBe(false);
    expect(s.structuredContent.results.map((r: any) => r.slug)).toEqual(['budget-laptop-15']);
    expect(JSON.parse(s.content[0].text).count).toBe(1);
    expect((await rpc('tools/call', { name: 'get_product', arguments: { slug: 'nope' } })).body.result.isError).toBe(true);
    expect((await rpc('tools/call', { name: 'compare_quotes', arguments: { quotes: [{ currency: 'USD', unitPrice: 1, quantity: 1 }] } })).body.result.isError).toBe(true);
    expect((await rpc('tools/call', { name: 'buy_now', arguments: {} })).body.error.code).toBe(-32602);
    expect((await rpc('resources/list')).body.error.code).toBe(-32601);

    sent.length = 0;
    const r = (await rpc('tools/call', { name: 'create_rfq', arguments: { email: 'buyer@co.test', product: 'Mesh office chair', quantity: 20, max_unit_price: 150, currency: 'usd', country: 'us' } })).body.result;
    expect(r.isError).toBe(false);
    expect(r.structuredContent.status).toBe('confirmation_sent');
    expect(sent).toHaveLength(1); expect(sent[0].to).toBe('buyer@co.test');
    const row = (await db.query(`SELECT kind, active, confirmed_at FROM shopping_requests WHERE email='buyer@co.test'`)).rows[0];
    expect(row).toMatchObject({ kind: 'business', active: false, confirmed_at: null });
    // owner's rule holds through MCP too: no RFQ or watch for delivery to Pakistan or sanctioned countries
    expect((await rpc('tools/call', { name: 'create_rfq', arguments: { email: 'pk@co.test', product: 'Mesh office chair', quantity: 20, country: 'pk' } })).body.result.isError).toBe(true);
    expect((await rpc('tools/call', { name: 'create_price_watch', arguments: { email: 'ir@co.test', product: '4K monitor', max_price: 250, currency: 'usd', country: 'ir' } })).body.result.isError).toBe(true);
    expect((await db.query(`SELECT count(*)::int n FROM shopping_requests WHERE email IN ('pk@co.test','ir@co.test')`)).rows[0].n).toBe(0);
    const w = (await rpc('tools/call', { name: 'create_price_watch', arguments: { email: 'shopper@co.test', product: '4K monitor', max_price: 250, currency: 'usd', brand: 'Dell', country: 'us', days: 60 } })).body.result;
    expect(w.isError).toBe(false); expect(w.structuredContent.status).toBe('confirmation_sent');
    expect((await db.query(`SELECT kind, source, brand, country_code, active FROM shopping_requests WHERE email='shopper@co.test'`)).rows[0]).toEqual({ kind: 'personal', source: 'api', brand: 'Dell', country_code: 'US', active: false });

    const metered = (await db.query(`SELECT endpoint, calls, errors FROM api_usage_daily d JOIN api_keys k ON k.id=d.key_id WHERE k.name='mcp' AND endpoint='MCP tools/call'`)).rows[0];
    expect(metered).toMatchObject({ calls: 8, errors: 4 });
  });
});
