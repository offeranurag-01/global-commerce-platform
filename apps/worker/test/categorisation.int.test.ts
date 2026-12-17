/** A10 categorisation rules v2: new imports and the one-off re-check of products placed by older rules. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const a10 = () => processJob(db, { DATABASE_URL: DB }, { id: `c-${Math.random()}`, data: { agentCode: 'A10', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const catId = async (name: string, parent: string) => (await db.query(`SELECT c.id FROM categories c JOIN categories p ON p.id=c.parent_id WHERE c.name=$1 AND p.name=$2`, [name, parent])).rows[0].id as string;
const placed = async (slug: string) => (await db.query(`SELECT c.name, p.name parent FROM products x JOIN categories c ON c.id=x.category_id JOIN categories p ON p.id=c.parent_id WHERE x.slug=$1`, [slug])).rows[0];
const add = async (slug: string, title: string, category: string | null, status = 'active') =>
  db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$2,'physical',$3,$4)`, [slug, title, status, category]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db.end(); });

describe('A10 categorisation', () => {
  it('re-checks products placed by older rules, moves only clear mistakes, then stops', async () => {
    await add('mug', 'Creative Cute Cat Paws Glass Tiger Paws Mug Office Coffee Mug Tumbler Cup Gift', await catId('Office furniture', 'Office and Business'));
    await add('wallet', 'Credit Card Holder Smart Minimalist Wallet Pocket Men Women Slim Cardholder', await catId("Women's clothing", 'Fashion and Lifestyle'));
    await add('curtains', 'Modern Minimalist Furnishings Decorative Blackout Curtains', await catId('Home entertainment', 'Electronics'));
    await add('glove', 'Pet Hair Remover Mitt Pet Hair Remover Gloves Deshedding Brush Glove For Dog Cat', await catId('Hair care', 'Beauty and Personal Care'));
    // A sensible existing choice the new rules also score is left alone, and so is a product nothing matches.
    await add('lamp', 'Decorative LED Table Lamp', await catId('Home decoration', 'Home and Kitchen'));
    await add('widget', 'Mystery Widget', await catId('Bags', 'Fashion and Lifestyle'));
    // v2 put football shirts from a "Sports & Entertainment" feed into Home entertainment; v3 moves them out on title evidence.
    await db.query(`INSERT INTO products (slug, title, product_type, status, category_id, source_category) VALUES ('jersey','AC Milan Away Player Version Soccer Jersey 2025/26 - L','physical','active',$1,'Sports & Entertainment')`, [await catId('Home entertainment', 'Electronics')]);
    // v3 split football kits ("Jersey+Shorts") into Fashion accessories on "shorts"; "home kit" + "jersey" clearly beat it.
    await add('kit', 'AC Milan Home Kit - Jersey+Shorts 2025/26 Kids', await catId('Fashion accessories', 'Fashion and Lifestyle'));
    // A product sitting in a category that is no longer active can still be moved out on title evidence.
    const inactive = await catId('Office furniture', 'Office and Business');
    await add('mug2', 'Cat Paws Glass Mug Office Coffee Mug Tumbler Cup', inactive);
    await db.query(`UPDATE categories SET status='hidden' WHERE id=$1`, [inactive]);
    // A new import still gets a category.
    await add('bank', 'Power Bank 20000mAh', null, 'research');

    const r = await a10();
    expect(r.assigned).toBe(1);
    expect(r.recheck.moved).toBe(7); // Examples are capped at 5 of the 7 moves and batch order is by id (random uuid), so check their shape, not which ones (flaky otherwise).
    expect(r.recheck.examples).toHaveLength(5); for (const e of r.recheck.examples) expect(e).toMatch(/^.+: .+ → .+$/);
    expect(await placed('mug')).toEqual({ name: 'Cookware', parent: 'Home and Kitchen' });
    expect(await placed('wallet')).toEqual({ name: 'Bags', parent: 'Fashion and Lifestyle' });
    expect(await placed('curtains')).toEqual({ name: 'Home decoration', parent: 'Home and Kitchen' });
    expect(await placed('glove')).toEqual({ name: 'Grooming accessories', parent: 'Pet Products' });
    expect((await placed('lamp')).name).toBe('Home decoration');
    expect((await placed('widget')).name).toBe('Bags');
    expect((await placed('bank')).name).toBe('Mobile accessories');
    expect(await placed('jersey')).toEqual({ name: 'Sports equipment', parent: 'Sports and Fitness' });
    expect(await placed('kit')).toEqual({ name: 'Sports equipment', parent: 'Sports and Fitness' });
    expect((await placed('mug2')).name).toBe('Cookware');
    await db.query(`UPDATE categories SET status='active' WHERE id=$1`, [inactive]);

    const state = (await db.query(`SELECT value FROM system_settings WHERE key='category_recheck'`)).rows[0].value;
    expect(state.version).toBe(4); expect(state.cursor).toBeNull(); expect(state.moved).toBe(7);
    // Once done for this rules version, the re-check does not run again (an owner's later manual change is respected).
    await db.query(`UPDATE products SET category_id=$1 WHERE slug='mug'`, [await catId('Office furniture', 'Office and Business')]);
    const again = await a10();
    expect(again.recheck.checked).toBe(0);
    expect((await placed('mug')).name).toBe('Office furniture');
  });
});
