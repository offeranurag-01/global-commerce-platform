import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

// Owner item 9 (17 Dec 2026): test the API and MCP server independently. This uses the official MCP TypeScript SDK client
// (not our own code) over real HTTP, exactly as Claude Desktop or another MCP client would connect.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';

const { migrate, seed } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
let db: pg.Pool; let app: any; let base = ''; let key = '';

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
  const pid = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status) VALUES ('travel-laptop-13','Travel Laptop 13 inch','physical',$1,'active') RETURNING id`, [cat])).rows[0].id;
  await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, status, availability, source_merchant, source_product_id)
    VALUES ($1,'affiliate','US','USD',699,0,'active','in_stock','store-a','t13')`, [pid]);
  const uid = (await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('sdk@agent.test','x',false) RETURNING id`)).rows[0].id;
  key = `bsk_live_${randomBytes(24).toString('base64url')}`;
  await db.query(`INSERT INTO api_keys (user_id, name, prefix, key_hash) VALUES ($1,'sdk',$2,$3)`, [uid, key.slice(0, 13), createHash('sha256').update(key).digest('hex')]);
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('MCP server with the official MCP SDK client', () => {
  it('connects, lists tools with valid schemas and calls them', async () => {
    const client = new Client({ name: 'independent-audit', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    expect(client.getServerVersion()?.name).toBe('buysense');
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['search_products', 'get_product', 'compare_quotes', 'create_rfq', 'create_price_watch']);
    const s: any = await client.callTool({ name: 'search_products', arguments: { query: 'laptop', country: 'US' } });
    expect(s.isError).toBe(false);
    expect(s.structuredContent.results[0]).toMatchObject({ slug: 'travel-laptop-13', lowestPrice: 699 });
    const p: any = await client.callTool({ name: 'get_product', arguments: { slug: 'travel-laptop-13' } });
    expect(p.structuredContent.offers[0].total).toBe(699);
    const c: any = await client.callTool({ name: 'compare_quotes', arguments: { quotes: [
      { supplier: 'A', currency: 'USD', unitPrice: 10, quantity: 100, shipping: 50 }, { supplier: 'B', currency: 'USD', unitPrice: 9, quantity: 100, shipping: 200 }] } });
    expect(c.structuredContent.quotes[c.structuredContent.bestIndex].supplier).toBe('A');
    const bad: any = await client.callTool({ name: 'get_product', arguments: { slug: 'missing-item' } });
    expect(bad.isError).toBe(true);
    await client.close();
  });

  it('refuses a client without a key', async () => {
    const client = new Client({ name: 'no-key', version: '1.0.0' });
    await expect(client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))).rejects.toThrow();
  });

  it('REST API over real HTTP: headers, limits and errors', async () => {
    const r = await fetch(`${base}/v1/products?q=laptop`, { headers: { Authorization: `Bearer ${key}` } });
    expect(r.status).toBe(200);
    expect(Number(r.headers.get('x-ratelimit-remaining'))).toBeGreaterThan(0);
    expect((await (await fetch(`${base}/v1/products`, { headers: { 'x-api-key': key } })).json()).message).toMatch(/Give q/);
    expect((await fetch(`${base}/v1/products?q=laptop`)).status).toBe(401);
  });

  it('the live smoke script (scripts/api-smoke.mjs) passes against a running server', async () => {
    const { execFile } = await import('node:child_process');
    const out = await new Promise<{ code: number; stdout: string }>((resolve) => {
      execFile(process.execPath, ['scripts/api-smoke.mjs', base], { env: { ...process.env, BUYSENSE_API_KEY: key, BUYSENSE_SMOKE_QUERY: 'laptop' } },
        (err, stdout) => resolve({ code: err ? (err as any).code ?? 1 : 0, stdout }));
    });
    expect(out.stdout).toMatch(/checks passed/);
    expect(out.code, out.stdout).toBe(0);
  }, 30_000);
});
