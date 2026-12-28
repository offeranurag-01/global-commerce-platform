/** Owner's standing scope rule (22 Dec 2026): all countries except the excluded ones, all legal trades except hazardous goods. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { AGENT_SCOPE_RULE, agentScope } from '@gacp/core';
import { computeSignals } from '../src/handlers/signals.js';
import { marketOfTheDay } from '../src/handlers/marketing.js';
import { affiliateMarketOfTheDay } from '../src/handlers/signals.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('agent scope rule', () => {
  it('names every country except the excluded ones and every legal trade except hazardous goods', () => {
    expect(AGENT_SCOPE_RULE).toMatch(/ALL countries/);
    expect(AGENT_SCOPE_RULE).toContain('PK');
    expect(AGENT_SCOPE_RULE).toMatch(/explosives/);
    // Owner 28 Dec 2026: the target is every country, trade, product line and service line; channels are only ways to reach people.
    expect(AGENT_SCOPE_RULE).toMatch(/every product line and every service line/);
    expect(AGENT_SCOPE_RULE).toMatch(/only ways to reach people/);
    expect(AGENT_SCOPE_RULE).toMatch(/India AND the rest of the world, for buyers and for sellers/);
    expect(agentScope().excludedCountries).toContain('PK');
    expect(agentScope().excludedCountries).not.toContain('US');
  });

  it('is part of the team signals every agent reads', async () => {
    const s = await computeSignals(db, 'US', new Date());
    expect(s.scope?.rule).toBe(AGENT_SCOPE_RULE);
  });

  it('A30 rotates its daily market through every country with offers, never an excluded one', async () => {
    const env = { DEFAULT_MARKET: 'US' };
    expect(await marketOfTheDay({ db, env, now: new Date('2026-12-22T00:00:00Z') })).toBe('US'); // no offers yet: the default market
    const merchant = (await db.query(`INSERT INTO merchants (name, slug) VALUES ('Scope Test','scope-test') RETURNING id`).catch(() => ({ rows: [] as any[] }))).rows[0]?.id ?? null;
    await db.query(`INSERT INTO countries (code, name, currency_code) VALUES ('PK','Pakistan','USD') ON CONFLICT DO NOTHING`);
    for (const c of ['IN', 'GB', 'PK']) {
      const p = (await db.query(`INSERT INTO products (slug, title, product_type, status) VALUES ($1,$2,'physical','active') RETURNING id`, [`scope-${c}`, `Scope item ${c}`])).rows[0].id;
      await db.query(`INSERT INTO offers (product_id, merchant_id, country_code, currency_code, price, status, availability, model, destination_url, source_merchant, source_product_id)
        VALUES ($1,$2,$3,'USD',10,'active','in_stock','affiliate','https://shop.example/x','Scope Test',$4)`, [p, merchant, c, 'x'+c]);
    }
    const days = [0, 1, 2, 3].map((d) => new Date(Date.UTC(2026, 11, 22 + d)));
    const picked = new Set(await Promise.all(days.map((now) => marketOfTheDay({ db, env, now }))));
    expect([...picked].sort()).toEqual(['GB', 'IN']);
  });

  it('A16 and A17 rotate through every active affiliate country, never an excluded one', async () => {
    await db.query(`UPDATE countries SET is_active=true, affiliate_enabled=true WHERE code='PK'`);
    const n = Number((await db.query(`SELECT count(*) n FROM countries WHERE is_active AND affiliate_enabled AND code <> 'PK'`)).rows[0].n);
    const seen = new Set<string>();
    for (let d = 0; d < n; d++) seen.add(await affiliateMarketOfTheDay({ db, env: {}, now: new Date(Date.UTC(2026, 11, 1 + d)) }));
    expect(seen.size).toBe(n);
    expect(seen.has('PK')).toBe(false);
    expect(seen.has('US') && seen.has('IN') && seen.has('BR')).toBe(true);
  });
});
