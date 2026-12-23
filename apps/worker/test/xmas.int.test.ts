/** Christmas push (15 Dec 2026, first US sale): A30 favours US partner gifts under $50 and posts a /christmas collection; A39 drafts a US ad. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMarketingFetchForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const base = { DATABASE_URL: DB, SITE_URL: 'https://buysense.test', CHRISTMAS_PROMO_UNTIL: '2099-01-01T00:00:00Z', SEASONAL_POSTS: 'on', SOCIAL_PRODUCT_POSTS: 'on' };
const run = (code: string, env: Record<string, string> = base) => processJob(db, env, { id: `x-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never).then((r: any) => r.result ?? r);
const adCalls: { url: string; body: string }[] = [];
const fakeFetch = (async (url: string, init?: RequestInit) => {
  adCalls.push({ url: String(url), body: init?.body ? String(init.body) : '' });
  if (String(url).endsWith('/adimages')) return new Response(JSON.stringify({ images: { 'a.png': { hash: `h${adCalls.length}` } } }), { status: 200 });
  const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });
  if (String(url).includes('/insights')) return json({ data: [{ spend: '0' }] });
  if (/act_123\?/.test(String(url))) return json({ name: 'BuySense', currency: 'INR', account_status: 1 });
  return json({ id: `x${adCalls.length}` });
}) as typeof fetch;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMarketingFetchForTests(fakeFetch);
  const amazon = (await db.query(`INSERT INTO affiliate_programmes (name, kind, status) VALUES ('Amazon Associates US','network','approved') RETURNING id`)).rows[0].id;
  const add = async (slug: string, model: string, country: string, cur: string, price: number, prog: string | null) => {
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance, published_at) VALUES ($1,$1,'physical','active','{}',now()) RETURNING id`, [slug])).rows[0].id;
    await db.query(`INSERT INTO product_images (product_id, url, usage_rights) VALUES ($1,$2,'merchant feed')`, [p, `https://img.test/${slug}.jpg`]);
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url, programme_id)
      VALUES ($1,$2,$3,$4,$5,'active','in_stock',$6,$8,'https://t.test/x',$7)`, [p, model, country, cur, price, prog ? 'Amazon' : 'Shop', prog, slug]);
  };
  await add('cj-shower-curtain', 'dropship', 'US', 'USD', 20, null);
  await add('other-us-mug', 'affiliate', 'US', 'USD', 15, null);
  await add('amazon-us-gift', 'affiliate', 'US', 'USD', 30, amazon);
  await add('expensive-us', 'affiliate', 'US', 'USD', 80, amazon);
  await add('india-kettle', 'affiliate', 'IN', 'INR', 900, null);
});
afterAll(async () => { setMarketingFetchForTests(null); await db?.end(); });

describe('Christmas push', () => {
  it('A30 posts Amazon US gifts under $50 first, never dropship, plus one /christmas collection post', async () => {
    await db.query(`UPDATE system_settings SET value='false' WHERE key='social_auto_publish'`);
    const r = await run('A30');
    expect(r).toMatchObject({ christmas: true, collectionPosts: 3, products: 2 });
    const slugs = (await db.query(`SELECT DISTINCT p.slug FROM social_posts s JOIN products p ON p.id=s.product_id`)).rows.map((x) => x.slug).sort();
    expect(slugs).toEqual(['amazon-us-gift', 'other-us-mug']);
    const col = (await db.query(`SELECT content FROM social_posts WHERE content->>'collection' IS NOT NULL AND platform='instagram'`)).rows[0].content;
    expect(col.link).toMatch(/^https:\/\/buysense\.test\/christmas\/(gifts-under-50|stocking-stuffers-under-25)\?utm_source=instagram&utm_medium=social&utm_campaign=a30-christmas$/);
    expect(col.text).toMatch(/#ad/);
  });
  it('with live PayPal, one own product under $25 leads, with honest delivery copy and never "Christmas"', async () => {
    await db.query(`DELETE FROM social_posts`);
    const live = { ...base, DROPSHIPPING_ENABLED: 'true', PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_ENV: 'live', PAYPAL_LIVE_ENABLED: 'true' };
    const r = await run('A30', live);
    expect(r.products).toBeGreaterThanOrEqual(2);
    const own = (await db.query(`SELECT s.content FROM social_posts s JOIN products p ON p.id=s.product_id WHERE p.slug='cj-shower-curtain' AND s.platform='facebook'`)).rows[0]?.content;
    expect(own.text).toMatch(/^(A New Year gift|Treat yourself): cj-shower-curtain/);
    expect(own.text).toMatch(/sold and shipped by BuySense\. Delivery: estimate shown on the product page before you pay\./);
    expect(own.text).not.toMatch(/christmas/i);
    await db.query(`DELETE FROM social_posts`);
  });
  it('while a30_focus is active, the carousel-ad product leads with utm_campaign=a30-newyear and "A New Year treat", even if posted recently', async () => {
    const live = { ...base, DROPSHIPPING_ENABLED: 'true', PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_ENV: 'live', PAYPAL_LIVE_ENABLED: 'true' };
    await db.query(`UPDATE system_settings SET value = jsonb_build_object('slugSuffixes','["curtain"]'::jsonb,'campaign','a30-newyear','delivery','usually 1-2 weeks','until','2099-01-01T00:00:00Z') WHERE key='a30_focus'`);
    await db.query(`INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, created_at) SELECT 'facebook', id, '{}', false, 'A30', 'published', now() - interval '2 days' FROM products WHERE slug='cj-shower-curtain'`);
    const r = await run('A30', live);
    expect(r.adFocus).toBe('cj-shower-curtain');
    const own = (await db.query(`SELECT s.content FROM social_posts s JOIN products p ON p.id=s.product_id WHERE p.slug='cj-shower-curtain' AND s.platform='facebook' AND s.content ? 'link'`)).rows[0].content;
    expect(own.link).toMatch(/\/p\/cj-shower-curtain\?utm_source=facebook&utm_medium=social&utm_campaign=a30-newyear$/);
    expect(own.text).toMatch(/^A New Year treat: cj-shower-curtain/);
    expect(own.text).toMatch(/Delivery: usually 1-2 weeks\./);
    await db.query(`UPDATE system_settings SET value = value || '{"until":"2000-01-01T00:00:00Z"}' WHERE key='a30_focus'`);
    await db.query(`DELETE FROM social_posts`);
  });
  it('A39 replaces an old product draft with one US Christmas ad for approval', async () => {
    const env = { ...base, PAID_ADVERTISING_ENABLED: 'true', META_ADS_ACCESS_TOKEN: 't', META_AD_ACCOUNT_ID: '123', META_PAGE_ID: '42' };
    await db.query(`INSERT INTO campaigns (name, channel, kind, status, payload, daily_budget, currency_code, created_by) VALUES ('old','meta','meta_ads','draft','{"title":"old"}',100,'INR','A39')`);
    const r = await run('A39', env);
    expect(r).toMatchObject({ drafted: 1, launched: 0 });
    const rows = (await db.query(`SELECT status, payload FROM campaigns WHERE kind='meta_ads' ORDER BY created_at`)).rows;
    expect(rows[0].status).toBe('cancelled');
    expect(rows[1].status).toBe('draft');
    expect(rows[1].payload).toMatchObject({ christmas: true, countries: ['US'], link: 'https://buysense.test/christmas/gifts-under-50?utm_source=meta&utm_medium=paid&utm_campaign=a39-christmas' });
    expect((await run('A39', env)).drafted).toBe(0); // one ad only
  });
  it('A39 drafts a carousel B ad of 3-4 real US gifts inside the running Christmas campaign, launched only after approval with no extra budget', async () => {
    const env = { ...base, PAID_ADVERTISING_ENABLED: 'true', META_ADS_ACCESS_TOKEN: 't', META_AD_ACCOUNT_ID: '123', META_PAGE_ID: '42' };
    for (const [slug, price] of [['amazon-us-socks', 12], ['amazon-us-candle', 22]] as const) {
      const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance, published_at) VALUES ($1,$1,'physical','active','{}',now()) RETURNING id`, [slug])).rows[0].id;
      await db.query(`INSERT INTO product_images (product_id, url, usage_rights) VALUES ($1,$2,'merchant feed')`, [p, `https://img.test/${slug}.jpg`]);
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url)
        VALUES ($1,'affiliate','US','USD',$2,'active','in_stock','Amazon',$3,'https://t.test/x')`, [p, price, slug]);
    }
    await db.query(`UPDATE campaigns SET status='active', budget=150, platform_ids='{"campaign":"c1","adset":"s1","ad":"a1","creative":"cr1"}' WHERE payload->>'christmas'='true' AND status='draft'`);
    const r = await run('A39', env);
    expect(r.drafted).toBe(1);
    const b = (await db.query(`SELECT id, status, payload FROM campaigns WHERE payload->>'abTest'='true'`)).rows;
    expect(b).toHaveLength(1);
    expect(b[0].status).toBe('draft');
    expect(b[0].payload.cards.length).toBeGreaterThanOrEqual(3);
    expect(b[0].payload.cards.every((c: { description: string; imageUrl: string }) => /^\$\d/.test(c.description) && c.imageUrl.startsWith('https://img.test/'))).toBe(true);
    expect(b[0].payload.message).toMatch(/delivery date before you pay/);
    expect(b[0].payload.dailyBudgetInr).toBe(0);
    expect((await run('A39', env)).drafted).toBe(0); // one B ad only
    adCalls.length = 0;
    await db.query(`UPDATE campaigns SET status='approved' WHERE id=$1`, [b[0].id]);
    const l = await run('A39', env);
    expect(l.launched).toBe(1);
    expect(adCalls.some((c) => c.url.endsWith('/campaigns') || c.url.endsWith('/adsets'))).toBe(false); // reuses the running campaign and ad set
    const creative = adCalls.find((c) => c.url.endsWith('/adcreatives'))!;
    expect(creative.body).toMatch(/child_attachments/);
    expect((await db.query(`SELECT status, budget::float b FROM campaigns WHERE id=$1`, [b[0].id])).rows[0]).toEqual({ status: 'active', b: 0 });
  });
  it('by default (owner 23 Dec: stop those posts) there is no Christmas push, no New Year focus and no seasonal words', async () => {
    const off = { DATABASE_URL: DB, SITE_URL: 'https://buysense.test', CHRISTMAS_PROMO_UNTIL: '2099-01-01T00:00:00Z',
      DROPSHIPPING_ENABLED: 'true', PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_ENV: 'live', PAYPAL_LIVE_ENABLED: 'true' };
    await db.query(`DELETE FROM social_posts`);
    await db.query(`UPDATE system_settings SET value = jsonb_build_object('slugSuffixes','["curtain"]'::jsonb,'campaign','a30-newyear','until','2099-01-01T00:00:00Z') WHERE key='a30_focus'`);
    const r = await run('A30', off);
    expect(r.christmas).toBeFalsy();
    expect(r.adFocus ?? null).toBeNull();
    const posts = (await db.query(`SELECT content FROM social_posts`)).rows.map((x) => JSON.stringify(x.content));
    expect(posts.length).toBeGreaterThan(0);
    for (const c of posts) { expect(c).not.toMatch(/new year|christmas|stocking|a30-newyear/i); }
    // Owner 23 Dec: business tools instead of products: no product posts, up to 3 business pages a day, the 24-48 hour finder first.
    expect(Number((await db.query(`SELECT count(*) n FROM social_posts WHERE product_id IS NOT NULL`)).rows[0].n)).toBe(0);
    const pages = (await db.query(`SELECT DISTINCT content->>'page' p FROM social_posts`)).rows.map((x) => x.p).sort();
    expect(pages).toEqual(['/rfq/analyse', '/rfq/new', '/supplier']);
    const find = (await db.query(`SELECT content FROM social_posts WHERE content->>'page'='/rfq/new' AND platform='facebook'`)).rows[0].content;
    expect(find.text).toMatch(/send you what we have found within 24-48 hours/);
    const sup = (await db.query(`SELECT content FROM social_posts WHERE content->>'page'='/supplier' AND platform='facebook'`)).rows[0].content;
    expect(sup.text).not.toMatch(/hours/);
    expect(r.productPosts).toBe(false);
    expect((await run('A30', off)).pagePosts).toBe(0); // the day's 3 are done
    await db.query(`UPDATE system_settings SET value = value || '{"until":"2000-01-01T00:00:00Z"}' WHERE key='a30_focus'`);
    await db.query(`DELETE FROM social_posts`);
  });
});
