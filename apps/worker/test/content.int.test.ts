/** A07, A12, A26, A41 on real Postgres data. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, SUPPORT_EMAIL: 'help@example.test' };
let db: pg.Pool;
const run = (code: string) => processJob(db, env, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('content and support agents', () => {
  it('A12 writes listing meta once and again only after the product changes', async () => {
    const id = (await db.query(`INSERT INTO products (slug, title, product_type, status, description) VALUES ('desk-lamp','LED desk lamp','physical','active','A dimmable LED lamp with a USB port for charging a phone.') RETURNING id`)).rows[0].id;
    expect((await run('A12')).listingsWritten).toBe(1);
    expect((await db.query(`SELECT title, description FROM seo_metadata WHERE entity_id=$1`, [id])).rows[0]).toEqual({ title: 'LED desk lamp | BuySense', description: 'A dimmable LED lamp with a USB port for charging a phone. Compare current offers and price history.' });
    expect((await run('A12')).listingsWritten).toBe(0);
    await db.query(`UPDATE products SET title='LED desk lamp v2', updated_at=now() + interval '1 second' WHERE id=$1`, [id]);
    expect((await run('A12')).listingsWritten).toBe(1);
    // A text stored from raw supplier copy before 29 Dec is written once more, without a change to the product.
    await db.query(`UPDATE products SET updated_at=now() - interval '1 hour' WHERE id=$1`, [id]);
    await db.query(`UPDATE seo_metadata SET description='Overview: Unique&nbsp;design.', updated_at=now() WHERE entity_id=$1`, [id]);
    expect((await run('A12')).listingsWritten).toBe(1);
    expect((await db.query(`SELECT description FROM seo_metadata WHERE entity_id=$1`, [id])).rows[0].description).toMatch(/^A dimmable LED lamp/);
    expect((await run('A12')).listingsWritten).toBe(0);
  });

  it('A26 approves clean drafts and rejects failing ones with reasons', async () => {
    const body = 'word '.repeat(320);
    await db.query(`INSERT INTO articles (slug, kind, title, body_md, status) VALUES ('good','buying_guide','How to choose a lamp',$1,'verifying'), ('bad','buying_guide','Lamps',$2,'verifying')`, [body, body + ' best price guaranteed']);
    const r = await run('A26');
    expect(r).toMatchObject({ approved: 1, rejected: 1 });
    const bad = (await db.query(`SELECT status, verification FROM articles WHERE slug='bad'`)).rows[0];
    expect(bad.status).toBe('rejected'); expect(bad.verification.issues).toContain('prohibited claim: unverifiable price claim');
  });

  it('A26 adds its result to what A25 stored and never wipes the category (S16.7)', async () => {
    await db.query(`INSERT INTO articles (slug, kind, title, body_md, status, generated_by, verification) VALUES ('kept','buying_guide','Kettles',$1,'verifying','A25','{"categoryId":"c1","model":"m"}')`, ['word '.repeat(320)]);
    await run('A26');
    const v = async () => (await db.query(`SELECT verification FROM articles WHERE slug='kept'`)).rows[0].verification;
    expect(await v()).toMatchObject({ categoryId: 'c1', model: 'm', agent: 'A26', ok: true });
    await db.query(`UPDATE articles SET status='published', published_at=now(), updated_at=now() - interval '8 days' WHERE slug='kept'`);
    expect((await run('A26')).publishedRechecked).toBe(1);
    expect(await v()).toMatchObject({ categoryId: 'c1', agent: 'A26' });
  });

  it('migration 0109 keeps the newest guide per category, archives the others with a pointer, and leaves the rest alone', async () => {
    const cats = (await db.query(`SELECT id FROM categories ORDER BY slug LIMIT 2`)).rows.map((r) => r.id);
    const p = async (slug: string, cat: string) => (await db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$1,'physical','research',$2) RETURNING id`, [slug, cat])).rows[0].id;
    const [a, b] = [await p('dup-a', cats[0]), await p('dup-b', cats[1])];
    const add = (slug: string, pid: string | null, days: number, by: string | null, verification = '{}') => db.query(`INSERT INTO articles (slug, kind, title, body_md, status, generated_by, product_ids, published_at, verification)
      VALUES ($1,'buying_guide',$1,'x','published',$2,$3,now() - make_interval(days => $4),$5)`, [slug, by, pid ? [pid] : [], days, verification]);
    await add('old-1', a, 9, 'A25'); await add('old-2', a, 5, 'A25', JSON.stringify({ categoryId: cats[0] })); await add('newest', a, 1, 'A25');
    await add('other-cat', b, 9, 'A25'); await add('by-hand', a, 9, null); await add('no-products', null, 9, 'A25');
    await db.query(readFileSync(new URL('../../../packages/db/migrations/0109_duplicate_guides.sql', import.meta.url), 'utf8'));
    const rows = (await db.query(`SELECT slug, status, verification->>'replacedBy' r FROM articles WHERE slug IN ('old-1','old-2','newest','other-cat','by-hand','no-products') ORDER BY slug`)).rows;
    expect(rows).toEqual([{ slug: 'by-hand', status: 'published', r: null }, { slug: 'newest', status: 'published', r: null }, { slug: 'no-products', status: 'published', r: null },
      { slug: 'old-1', status: 'archived', r: 'newest' }, { slug: 'old-2', status: 'archived', r: 'newest' }, { slug: 'other-cat', status: 'published', r: null }]);
  });

  it('A07 reports rising and unmet searches from our own data only', async () => {
    await db.query(`INSERT INTO search_history (query, results, searched_at) SELECT 'Air Fryer', 0, now() - interval '1 day' FROM generate_series(1,4)`);
    await db.query(`INSERT INTO search_history (query, results, searched_at) VALUES ('air fryer', 0, now() - interval '10 days')`);
    const r = await run('A07');
    expect(r.risingSearches[0]).toMatchObject({ query: 'air fryer', this_week: 4, prev_week: 1, growth: 2.5 });
    expect(r.unmetDemand[0]).toMatchObject({ query: 'air fryer', n: 5 });
    // Team signals: shared with the agents that act on them, with a gap list for the owner.
    expect(r.handedTo).toEqual(['A06', 'A61', 'A30', 'A25']);
    const sig = (await db.query(`SELECT value FROM system_settings WHERE key='team_signals'`)).rows[0].value;
    expect(sig.gaps[0]).toMatchObject({ keyword: 'air fryer' });
    expect(sig.hotKeywords.some((k: any) => k.keyword === 'air fryer' && k.source === 'site search')).toBe(true);
    expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE created_by='A07' AND agent_code='A30'`)).rows[0].n).toBe(1);
    expect((await db.query(`SELECT title FROM owner_actions WHERE dedupe_key LIKE 'a07-gaps:%'`)).rows[0].title).toMatch(/air fryer/);
  });

  it('A41 triages enquiries, drafts policy replies, and asks the owner to reply', async () => {
    await db.query(`INSERT INTO customer_enquiries (email, subject, body) VALUES ('a@example.test','Data','Please delete my personal data'), ('b@example.test',NULL,'Hello there, nice site')`);
    const r = await run('A41');
    expect(r).toMatchObject({ triaged: 2, drafted: 1, openEnquiries: 2, byCategory: { privacy: 1, other: 1 } });
    expect((await db.query(`SELECT reply_draft FROM customer_enquiries WHERE email='a@example.test'`)).rows[0].reply_draft).toContain('help@example.test');
    const a = (await db.query(`SELECT kind, urgency FROM owner_actions WHERE dedupe_key LIKE 'a41-waiting-%'`)).rows[0];
    expect(a).toEqual({ kind: 'legal', urgency: 'urgent' });
    expect((await run('A41')).triaged).toBe(0);
  });

  it('A46 counts recurring issues and slow replies', async () => {
    await db.query(`UPDATE customer_enquiries SET created_at = now() - interval '3 days'`);
    const r = await run('A46');
    expect(r.openOver48h).toBe(2);
    expect(r.enquiriesByCategory).toEqual(expect.arrayContaining([{ category: 'privacy', last30: 1, prev30: 0 }]));
  });

  it('A29 reports market coverage and demand without local offers, publishes no fake hreflang', async () => {
    await db.query(`INSERT INTO analytics_events (event, session_id, country_code) SELECT 'page_view', 's'||g, 'DE' FROM generate_series(1,25) g`);
    const r = await run('A29');
    expect(r.demandWithoutOffers).toEqual([{ country: 'DE', sessions28d: 25 }]);
    expect(r.hreflang).toMatch(/no hreflang alternates/);
  });

  it('A05 turns measured data into priorities and keeps paid ads at zero', async () => {
    const r = await run('A05');
    expect(r.priorities.join(' ')).toMatch(/air fryer/);
    expect(r.priorities.join(' ')).toMatch(/DE/);
    expect(r.priorities.join(' ')).toMatch(/Paid advertising budget stays 0/);
  });
});
