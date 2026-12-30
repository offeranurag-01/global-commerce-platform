/** A61 Growth + marketing agents (A30, A33, A34, A36, A39) on real rows, platforms replaced by a local stand-in. Requires TEST_DATABASE_URL. */
import { NOT_A_PRODUCT } from '../src/handlers/marketing.js';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMarketingFetchForTests, setMailTransportForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const base = { DATABASE_URL: DB, SITE_URL: 'https://buysense.test', DEFAULT_MARKET: 'IN', SOCIAL_PRODUCT_POSTS: 'on' };
const run = (code: string, env: Record<string, string> = base) => processJob(db, env, { id: `g-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const calls: { url: string; body: string }[] = [];
let failCreative = false;
let spendToday = '0';
let n = 0;
const fakeFetch = (async (url: string, init?: RequestInit) => {
  const body = init?.body ? String(init.body) : ''; calls.push({ url: String(url), body });
  const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });
  if (String(url).includes('/insights')) return json({ data: [{ spend: spendToday, clicks: '42', inline_link_clicks: '30', impressions: '1000', cpc: '2.38' }] });
  if (String(url).includes('fields=access_token')) return json({ access_token: 'page-token-xyz', id: 'pg1' });
  if (/act_123\?/.test(String(url))) return json({ name: 'BuySense', currency: 'INR', account_status: 1, timezone_name: 'Asia/Kolkata' });
  if (String(url).endsWith('/adimages')) return json({ images: { 'ad.png': { hash: 'hash123' } } });
  if (String(url).endsWith('/adcreatives') && failCreative) { failCreative = false; return new Response(JSON.stringify({ error: { message: 'Invalid parameter', error_subcode: 1487390, error_user_msg: 'Page not allowed' } }), { status: 400 }); }
  return json({ id: `id${++n}` });
}) as typeof fetch;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query('DELETE FROM social_posts'); // migrations queue the owner's real posts for fixed dates; once due, they would be published here too
  setMarketingFetchForTests(fakeFetch);
  setMailTransportForTests(() => ({ sendMail: async () => ({ messageId: `m${Math.random()}` }), verify: async () => true }));
  const cat = (await db.query(`SELECT id FROM categories WHERE parent_id IS NULL LIMIT 1`)).rows[0].id;
  for (const [i, slug] of ['kettle', 'lamp', 'mug'].entries()) {
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance, category_id, description, published_at) VALUES ($1,$2,'physical','active','{}',$3,$4, now()) RETURNING id`,
      [slug, `Test ${slug}`, cat, 'x'.repeat(i === 2 ? 10 : 300)])).rows[0].id;
    if (i < 2) await db.query(`INSERT INTO product_images (product_id, url, usage_rights) VALUES ($1,$2,'merchant feed')`, [p, `https://img.test/${slug}.jpg`]);
    const o = (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url)
      VALUES ($1,'affiliate','IN','INR',$2,'active','in_stock','Shop','s${i}','https://t.test/${slug}') RETURNING id`, [p, 1000 + i])).rows[0].id;
    // Real price history: kettle was 1400 last week, so it is a 28.6% deal.
    if (i === 0) await db.query(`INSERT INTO price_history (offer_id, price, currency_code, observed_at, source) VALUES ($1,1400,'INR', now() - interval '5 days','feed')`, [o]);
  }
});
afterAll(async () => { setMarketingFetchForTests(null); await db?.end(); });

describe('A61 Growth Agent', () => {
  it('sets targets from real data, features deals first, flags weak listings and gives suggestions', async () => {
    await db.query(`INSERT INTO page_views_daily (day, path, source, views) VALUES (current_date,'/p/kettle','google',1),(current_date,'/','direct',1),(current_date,'/p/kettle','internal',4)`);
    const r = await run('A61');
    expect(r.targets.sessions).toMatchObject({ actual: 2, target: 100, basis: expect.stringMatching(/first milestone/) });
    expect(r.targets.live_products.actual).toBe(3);
    expect(r.featured).toBe(3);
    const top = (await db.query(`SELECT slug, deal_pct::float FROM products WHERE featured_rank=1`)).rows[0];
    expect(top).toEqual({ slug: 'kettle', deal_pct: 28.57 });
    // A "drop" above 80% (feed history in cents) is a unit mix-up, never a deal.
    const lampOffer = (await db.query(`SELECT o.id FROM offers o JOIN products p ON p.id=o.product_id WHERE p.slug='lamp'`)).rows[0].id;
    await db.query(`INSERT INTO price_history (offer_id, price, currency_code, observed_at, source) VALUES ($1,100100,'INR', now() - interval '2 days','feed')`, [lampOffer]);
    await run('A61');
    expect((await db.query(`SELECT deal_pct FROM products WHERE slug='lamp'`)).rows[0].deal_pct).toBeNull();
    expect(r.weakListings).toBe(1); // mug: short description, no image
    expect(r.queued).toContain('A27 internal links');
    expect(r.suggestions.join(' ')).toMatch(/needs your OK to post/);
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE dedupe_key LIKE 'a61-daily:%'`)).rows[0].n).toBe(1);
    // Second run the same week keeps the target and refreshes the actual.
    await db.query(`UPDATE page_views_daily SET views = views + 1 WHERE path='/' AND source='direct'`);
    expect((await run('A61')).targets.sessions).toMatchObject({ actual: 3, target: 100 });
  });

  it('tracks the owner\'s monthly revenue target from commission and margin, never GMV', async () => {
    // Migration 0093 closed the December target (value 0, owner 23 Dec); the mechanism still works when a target is set.
    await db.query(`UPDATE business_targets SET value=5000 WHERE key='monthly_revenue_usd'`);
    const prog = (await db.query(`INSERT INTO affiliate_programmes (name, kind, status) VALUES ('Rev test','network','approved') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO commissions (programme_id, network_transaction_id, status, amount, currency_code, sale_amount, event_at) VALUES
      ($1,'t1','approved',12.50,'USD',250,now()), ($1,'t2','pending',7.50,'USD',150,now()), ($1,'t3','reversed',99,'USD',900,now())`, [prog]);
    const r = await run('A61');
    expect(r.revenue).toMatchObject({ target: 5000, actual: 20, approvedCommissionUsd: 12.5, pendingCommissionUsd: 7.5, directMarginUsd: 0 });
    expect(r.revenue.neededPerDay).toBeGreaterThan(0);
    expect(r.suggestions[0]).toMatch(/^Revenue \d{4}-\d{2}: \$20\.00 of \$5000/);
    expect((await db.query(`SELECT actual::float FROM monthly_targets WHERE metric='revenue_usd'`)).rows[0].actual).toBe(20);
    await db.query(`DELETE FROM commissions WHERE programme_id=$1`, [prog]);
  });
});

describe('marketing agents', () => {
  it('A30 drafts posts with disclosure; A33 publishes only approved posts', async () => {
    await db.query(`UPDATE system_settings SET value='false' WHERE key='social_auto_publish'`);
    const r = await run('A30');
    expect(r.drafted).toBeGreaterThanOrEqual(3);
    const post = (await db.query(`SELECT id, content, disclosure_included FROM social_posts WHERE platform='facebook' AND created_by='A30' ORDER BY created_at LIMIT 1`)).rows[0];
    expect(post.disclosure_included).toBe(true);
    expect(post.content.text).toMatch(/#ad/);
    expect(post.content.link).toMatch(/^https:\/\/buysense\.test\/p\/.+utm_source=facebook/);
    const env = { ...base, SOCIAL_PUBLISHING_ENABLED: 'true', META_PAGE_ID: '42', META_PAGE_ACCESS_TOKEN: 'page-token-secret' };
    expect((await run('A33', env)).published).toBe(0); // nothing approved yet
    await db.query(`UPDATE social_posts SET status='approved', approved_at=now() WHERE id=$1`, [post.id]);
    expect((await run('A33', env)).published).toBe(1);
    expect(calls.some((c) => c.url.endsWith('/v26.0/42/feed'))).toBe(true);
    // Page posts use the Page token from GET /{page}?fields=access_token, never the system-user token itself.
    const feed = calls.find((c) => c.url.endsWith('/v26.0/42/feed'))!;
    expect(new URLSearchParams(feed.body).get('access_token')).toBe('page-token-xyz');
    expect((await db.query(`SELECT status, platform_post_id FROM social_posts WHERE id=$1`, [post.id])).rows[0].status).toBe('published');
  });

  it('with auto-publish on (owner decision), A30 posts are approved at once and A33 publishes within the daily cap', async () => {
    await db.query(`DELETE FROM social_posts`);
    await db.query(`UPDATE system_settings SET value='true' WHERE key='social_auto_publish'`);
    const r = await run('A30');
    expect(r).toMatchObject({ autoPublish: true });
    expect(r.autoApproved).toBe(r.drafted);
    expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE dedupe_key LIKE 'a33-auto-%'`)).rows[0].n).toBe(1);
    const env = { ...base, SOCIAL_PUBLISHING_ENABLED: 'true', META_PAGE_ID: '42', META_PAGE_ACCESS_TOKEN: 'page-token-secret' };
    const pub = await run('A33', env);
    const fb = Number((await db.query(`SELECT count(*) n FROM social_posts WHERE platform='facebook' AND status='published' AND published_at > now() - interval '1 day'`)).rows[0].n);
    expect(fb).toBeLessThanOrEqual(6);
    expect(pub.published).toBeGreaterThan(0);
    await db.query(`DELETE FROM social_posts`);
  });

  it('A34 keeps pins queued while Pinterest refuses access, tells the owner, and posts once access works', async () => {
    await db.query(`DELETE FROM social_posts`);
    await db.query(`INSERT INTO social_posts (platform, status, content, approved_at, disclosure_included) VALUES ('pinterest','approved',$1, now(), true)`,
      [JSON.stringify({ title: 'Kettle', text: 'A kettle', link: 'https://buysense.test/p/kettle', imageUrl: 'https://img.test/kettle.jpg' })]);
    const env = { ...base, SOCIAL_PUBLISHING_ENABLED: 'true', PINTEREST_ACCESS_TOKEN: 'pin-token', PINTEREST_BOARD_ID: 'b1' };
    setMarketingFetchForTests((async () => new Response(JSON.stringify({ message: 'Missing boards:write, pins:write' }), { status: 401 })) as typeof fetch);
    try {
      const r = await run('A34', env);
      expect(r).toMatchObject({ blocked: 1, failed: 0 });
      expect((await db.query(`SELECT status FROM social_posts WHERE platform='pinterest'`)).rows[0].status).toBe('approved');
      expect((await db.query(`SELECT count(*)::int n FROM system_settings WHERE key='pinterest_blocked'`)).rows[0].n).toBe(1);
      expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE title LIKE 'Pinterest pins wait%'`)).rows[0].n).toBe(1);
    } finally { setMarketingFetchForTests(fakeFetch); }
    const ok = await run('A34', env);
    expect(ok.published).toBe(1);
    expect((await db.query(`SELECT count(*)::int n FROM system_settings WHERE key='pinterest_blocked'`)).rows[0].n).toBe(0);
    await db.query(`DELETE FROM social_posts`);
  });

  it('when Meta blocks API access, A33 and A39 raise one owner action and keep work queued, then resume by themselves', async () => {
    await db.query(`DELETE FROM social_posts`);
    await db.query(`INSERT INTO social_posts (platform, status, content, approved_at, disclosure_included) VALUES ('facebook','approved',$1, now(), true)`,
      [JSON.stringify({ title: 'Kettle', text: 'A kettle', link: 'https://buysense.test/p/kettle' })]);
    const env = { ...base, SOCIAL_PUBLISHING_ENABLED: 'true', META_PAGE_ID: '42', META_PAGE_ACCESS_TOKEN: 'page-token-secret',
      PAID_ADVERTISING_ENABLED: 'true', META_ADS_ACCESS_TOKEN: 't', META_AD_ACCOUNT_ID: '123' };
    const blocked = new Response(JSON.stringify({ error: { message: 'API access blocked.', type: 'OAuthException', code: 200, error_subcode: 5258005 } }), { status: 400 });
    setMarketingFetchForTests((async () => blocked.clone()) as typeof fetch);
    try {
      expect(await run('A33', env)).toMatchObject({ blocked: 1, failed: 0 });
      expect((await db.query(`SELECT status FROM social_posts WHERE platform='facebook'`)).rows[0].status).toBe('approved');
      const ads = await run('A39', env);
      expect(ads).toMatchObject({ blocked: true });
      expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE title LIKE 'Meta API blocked%'`)).rows[0].n).toBe(1);
      expect((await db.query(`SELECT count(*)::int n FROM system_settings WHERE key='meta_blocked'`)).rows[0].n).toBe(1);
    } finally { setMarketingFetchForTests(fakeFetch); }
    expect((await run('A33', env)).published).toBeGreaterThan(0);
    expect((await db.query(`SELECT count(*)::int n FROM system_settings WHERE key='meta_blocked'`)).rows[0].n).toBe(0);
    await db.query(`DELETE FROM social_posts`);
  });

  it('A36 mails only confirmed subscribers, after approval, with unsubscribe', async () => {
    const env = { ...base, EMAIL_MARKETING_ENABLED: 'true', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x' };
    expect((await run('A36', env)).drafted).toBe(false); // no subscribers yet
    await db.query(`INSERT INTO marketing_consent (email, channel, status, source) VALUES ('a@example.com','email','opted_in','newsletter_double_opt_in'),('b@example.com','email','opted_out','newsletter_double_opt_in')`);
    await db.query(`DELETE FROM social_posts`); // let the same products be picked again
    expect((await run('A36', env)).drafted).toBe(true);
    expect((await run('A36', env)).sent).toBe(0); // not approved
    await db.query(`UPDATE campaigns SET status='approved', approved_at=now() WHERE kind='email'`);
    expect((await run('A36', env)).sent).toBe(1);
    const log = (await db.query(`SELECT to_email FROM email_log WHERE kind='marketing'`)).rows;
    expect(log).toEqual([{ to_email: 'a@example.com' }]);
    expect((await db.query(`SELECT status, sent_count FROM campaigns WHERE kind='email'`)).rows[0]).toEqual({ status: 'sent', sent_count: 1 });
    expect((await db.query(`SELECT stop_token FROM marketing_consent WHERE email='a@example.com'`)).rows[0].stop_token).toMatch(/^[0-9a-f]{32}$/);
  });

  it('A39 drafts within the Rs 100 cap, launches only after approval and pauses at the cap', async () => {
    const env = { ...base, PAID_ADVERTISING_ENABLED: 'true', META_ADS_ACCESS_TOKEN: 'ads-token-secret', META_AD_ACCOUNT_ID: '123', META_PAGE_ID: '42' };
    expect((await db.query(`SELECT amount::float a FROM budgets WHERE key='paid_ads_daily_inr'`)).rows[0].a).toBe(100);
    await db.query(`DELETE FROM campaigns`);
    const r1 = await run('A39', env);
    expect(r1).toMatchObject({ cap: 100, drafted: 1, launched: 0 });
    expect(calls.filter((c) => c.url.includes('/campaigns')).length).toBe(0); // nothing created at Meta before approval
    await db.query(`UPDATE campaigns SET status='approved' WHERE kind='meta_ads'`);
    const r2 = await run('A39', env);
    expect(r2.launched).toBe(1);
    const create = calls.find((c) => c.url.endsWith('act_123/campaigns'))!;
    expect(new URLSearchParams(create.body).get('daily_budget')).toBe('10000'); // Rs 100 in paise
    expect(calls.every((c) => !c.url.includes('ads-token-secret') || c.url.includes('access_token='))).toBe(true);
    // A failure part-way keeps the approval and reuses what Meta already has, with Meta's real reason in the error.
    await db.query(`UPDATE campaigns SET status='approved', platform_ids='{}' WHERE kind='meta_ads'`);
    failCreative = true; calls.length = 0;
    expect((await run('A39', env)).launched).toBe(0);
    const failed = (await db.query(`SELECT status, error, platform_ids FROM campaigns WHERE kind='meta_ads'`)).rows[0];
    expect(failed.status).toBe('approved');
    expect(failed.error).toMatch(/creative step: Meta 400: Invalid parameter \(Page not allowed – subcode 1487390\)/);
    expect(failed.platform_ids).toMatchObject({ imageHash: 'hash123' });
    calls.length = 0;
    expect((await run('A39', env)).launched).toBe(1);
    expect(calls.filter((c) => c.url.endsWith('act_123/campaigns') || c.url.endsWith('act_123/adsets')).length).toBe(0); // reused, not duplicated
    expect(new URLSearchParams(calls.find((c) => c.url.endsWith('/adcreatives'))!.body).get('object_story_spec')).toContain('"image_hash":"hash123"');
    spendToday = '96.5';
    const r3 = await run('A39', env);
    expect(r3.paused).toBe(1);
    expect((await db.query(`SELECT status FROM campaigns WHERE kind='meta_ads'`)).rows[0].status).toBe('paused');
    expect((await db.query(`SELECT spend::float, clicks, cpc::float FROM ad_spend_daily`)).rows[0]).toEqual({ spend: 96.5, clicks: 42, cpc: 2.38 });
  });

  it('A39 does nothing when the budget is 0', async () => {
    await db.query(`UPDATE budgets SET amount=0 WHERE key='paid_ads_daily_inr'`);
    spendToday = '0';
    const r = await run('A39', { ...base, PAID_ADVERTISING_ENABLED: 'true', META_ADS_ACCESS_TOKEN: 't', META_AD_ACCOUNT_ID: '123', META_PAGE_ID: '42' });
    expect(r).toMatchObject({ cap: 0, paused: 0 });
    expect(r.drafted).toBeUndefined();
  });
});

describe('A09 re-screen and A15 margin floor (14 Dec fixes)', () => {
  it('clears products flagged by the old keyword list, keeps owner-reviewed ones as they are', async () => {
    const a = (await db.query(`INSERT INTO products (slug, title, description, product_type, status, compliance) VALUES ('top','Navy Animal Printed Ruched Top','Ivory trim','physical','needs_review',
      '{"legal":false,"safety":false,"licence":true,"distributionRights":true,"flags":["wildlife"],"screen":"keyword screen v1 (not a legal review)"}') RETURNING id`)).rows[0].id;
    const r = await run('A09');
    expect(r.clearedByRescreen).toBe(1);
    const p = (await db.query(`SELECT status, compliance FROM products WHERE id=$1`, [a])).rows[0];
    expect(p.status).not.toBe('needs_review');
    expect(p.compliance).toMatchObject({ legal: true, safety: true, flags: [] });
  });

  it('sends a live product the newer keyword list flags to review, once, never one the owner reviewed (S9.5)', async () => {
    const add = async (slug: string, title: string, compliance: object) => (await db.query(`INSERT INTO products (slug, title, description, product_type, status, compliance) VALUES ($1,$2,'A famous brand story in the text','physical','active',$3) RETURNING id`, [slug, title, JSON.stringify(compliance)])).rows[0].id;
    const old = { legal: true, safety: true, licence: true, distributionRights: true, flags: [], screen: 'keyword screen v2 (not a legal review)' };
    const needle = await add('needle', 'Manual Microneedle', old), reviewed = await add('needle-ok', 'Derma roller', { ...old, reviewedBy: 'owner' }), shelf = await add('shelf', 'Bathroom shelf', old);
    const get = async (id: string) => (await db.query(`SELECT status, compliance FROM products WHERE id=$1`, [id])).rows[0];
    await run('A09');
    expect(await get(needle)).toMatchObject({ status: 'needs_review', compliance: { legal: false, flags: ['medical_device'] } });
    expect((await get(reviewed)).status).toBe('active');
    expect(await get(shelf)).toMatchObject({ status: 'active', compliance: { legal: true, titleScreen: expect.stringContaining('v3') } }); // only the title counts
    await run('A09');
    expect((await get(needle)).status).toBe('needs_review');
    await db.query(`DELETE FROM products WHERE id = ANY($1::uuid[])`, [[needle, reviewed, shelf]]);
  });

  it('A15 fills a missing margin floor on an already-priced supplier offer and sends it back to A09', async () => {
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance) VALUES ('pod-mug','Logo mug','physical','research','{}') RETURNING id`)).rows[0].id;
    const cb = { fixed: { supplierCost: 8, shipping: 5, packaging: 0, paymentFixedFee: 0.3, dutiesAndTaxes: 0 },
      rates: { paymentProcessingRate: 0.044, fxRate: 0.03, returnProvisionRate: 0.03, replacementProvisionRate: 0.01, riskReserveRate: 0.01 }, targetMargin: null, minimumMargin: null };
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, cost_breakdown, shipping_price)
      VALUES ($1,'print_on_demand','US','USD',0,'pending','in_stock','Printful','pf:1',$2,5)`, [p, JSON.stringify(cb)]);
    const r1 = await run('A15');
    expect(r1.awaitingCategory).toBe(0); // POD uses the personalised margin band without a category
    const o = (await db.query(`SELECT price::float, min_price::float FROM offers WHERE source_product_id='pf:1'`)).rows[0];
    expect(o.price).toBeGreaterThan(13);
    await db.query(`UPDATE offers SET min_price=NULL WHERE source_product_id='pf:1'`);
    await db.query(`UPDATE products SET status='research' WHERE id=$1`, [p]);
    await run('A15');
    expect((await db.query(`SELECT min_price::float FROM offers WHERE source_product_id='pf:1'`)).rows[0].min_price).toBe(o.price);
    expect((await db.query(`SELECT status FROM products WHERE id=$1`, [p])).rows[0].status).toBe('pending');
  });
});

describe('A23 indexability', () => {
  it('indexes live products with an image, a priced offer and real content; not ones without an image', async () => {
    await run('A23');
    const rows = Object.fromEntries((await db.query(`SELECT slug, indexable FROM products WHERE slug IN ('kettle','mug')`)).rows.map((r) => [r.slug, r.indexable]));
    expect(rows).toEqual({ kettle: true, mug: false }); // mug: no image, short description
  });
});

describe('A30 page posts', () => {
  it('shares the newest guide page from the sitemap once, with its own title and image', async () => {
    await db.query(`DELETE FROM social_posts`);
    // The business pages (quote tool, supplier, business, developers, AI) were shared yesterday, so none is due yet.
    await db.query(`INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, created_at) VALUES ${['/rfq/new','/rfq/analyse','/supplier','/business','/developers','/ai','/watch','/widgets'].map((p) => `('facebook', '{"page":"${p}","text":"x"}', false, 'A30', 'published', now() - interval '21 hours')`).join(',')}`);
    vi.stubGlobal('fetch', async (u: string) => {
      if (String(u).endsWith('/sitemap.xml')) return new Response('<urlset><url><loc>https://buysense.test/guides/old-guide</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://buysense.test/guides/best-gifts-for-dad</loc><lastmod>2026-12-15</lastmod></url><url><loc>https://buysense.test/p/kettle</loc></url></urlset>');
      if (String(u).endsWith('/guides/best-gifts-for-dad')) return new Response('<html><head><title>Best gifts for Dad under $50 | BuySense</title><meta property="og:image" content="https://buysense.test/og/dad.png"></head></html>');
      return new Response('', { status: 404 });
    });
    try {
      const r = await run('A30');
      expect(r.pagePosts).toBe(3);
      const p = (await db.query(`SELECT content FROM social_posts WHERE content->>'page' LIKE '/guides/%' AND platform='facebook'`)).rows[0].content;
      expect(p).toMatchObject({ page: '/guides/best-gifts-for-dad', title: 'Best gifts for Dad under $50', imageUrl: 'https://buysense.test/og/dad.png' });
      expect(p.link).toMatch(/utm_campaign=a30-page/);
      expect(p.text).toMatch(/#ad/);
      await db.query(`UPDATE social_posts SET created_at = now() - interval '1 day'`);
      expect((await run('A30')).pagePosts).toBe(3); // next day: the older guide, never the same page again
      expect((await db.query(`SELECT count(DISTINCT content->>'page')::int n, count(*)::int c FROM social_posts WHERE content ? 'page'`)).rows[0]).toEqual({ n: 10, c: 14 }); // 2 guides + the 8 earlier business-page posts
      // Pinterest publisher paused (app on Trial access, 16 Dec): no Pinterest drafts until it is resumed.
      await db.query(`UPDATE agent_definitions SET paused=true WHERE code='A34'`);
      await db.query(`DELETE FROM social_posts`);
      await db.query(`DELETE FROM system_settings WHERE key='demand_focus'`); // seeded by migration 0093; start with no list
      expect((await run('A30')).pagePosts).toBe(2);
      expect((await db.query(`SELECT count(*)::int n FROM social_posts WHERE platform='pinterest'`)).rows[0].n).toBe(0);
      // Owner item 7: with no quote-tool post in 3 days, it leads the page post, framed for B2B buyers.
      // Owner 23 Dec: the 24-48 hour supplier finder leads the rotation.
      const rfq = (await db.query(`SELECT content FROM social_posts WHERE content->>'page'='/rfq/new' AND platform='facebook'`)).rows[0].content;
      expect(rfq.text).toMatch(/24-48 hours/); expect(rfq.link).toMatch(/utm_campaign=a30-b2b-find/);
      expect(rfq.text).not.toMatch(/For example/); // no demand topics yet: the copy is unchanged
      // 24 Dec (agents as one team): the buyer post names what the team is sourcing now, trade words only.
      await db.query(`INSERT INTO system_settings (key, value) VALUES ('demand_focus', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ topics: ['Basmati rice', 'Spices', 'Fresh vegetables', 'Packaged food'] })]);
      await db.query(`DELETE FROM social_posts WHERE content->>'page'='/rfq/new'`);
      await db.query(`UPDATE social_posts SET created_at = now() - interval '1 day'`);
      await run('A30');
      const rfq2 = (await db.query(`SELECT content FROM social_posts WHERE content->>'page'='/rfq/new' AND platform='facebook'`)).rows[0].content;
      expect(rfq2.text).toMatch(/For example: basmati rice, [^,\n]+, [^,\n]+, or anything else your business buys\./); expect(rfq2.text).not.toMatch(/spices|vegetables/);
      // 27 Dec: a buyer's own request text never reaches a public post, only the Admin market list.
      await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind, confirmed_at) VALUES
        ('buyer@example.test', 'Private widget order for Acme', 'widget', 2, 'USD', 'ct-post', 'st-post', 'business', now())`);
      await db.query(`DELETE FROM social_posts WHERE content->>'page'='/rfq/new'`);
      await db.query(`UPDATE social_posts SET created_at = now() - interval '1 day'`);
      await run('A30');
      const rfq3 = (await db.query(`SELECT content FROM social_posts WHERE content->>'page'='/rfq/new' AND platform='facebook'`)).rows[0].content;
      expect(rfq3.text).not.toMatch(/widget|acme/i); expect(rfq3.text).toContain('For example: basmati rice, '); // the market list only
      await db.query(`DELETE FROM shopping_requests WHERE email='buyer@example.test'`);
      // 30 Dec: a market-list entry that reads like a test or note is never an example (the 27 Dec post).
      for (const t of ['test - internal form check, ignore', 'Dummy item', 'TODO']) expect(NOT_A_PRODUCT.test(t)).toBe(true);
      for (const t of ['Basmati rice', 'Lab testing services', 'Sample bags', 'Spices']) expect(NOT_A_PRODUCT.test(t)).toBe(false);
      await db.query(`DELETE FROM system_settings WHERE key='demand_focus'`);
      // Next day the next business page in the rotation, with the worldwide supplier copy and its own image.
      await db.query(`UPDATE social_posts SET created_at = now() - interval '1 day'`);
      await run('A30');
      const sup = (await db.query(`SELECT content FROM social_posts WHERE content->>'page'='/supplier' AND platform='facebook'`)).rows[0].content;
      expect(sup.link).toMatch(/utm_campaign=a30-b2b-supplier/); expect(sup.imageUrl).toMatch(/\/ads\/supplier-1080\.png$/); expect(sup.text).toMatch(/#b2b/);
    } finally { vi.unstubAllGlobals(); await db.query(`UPDATE agent_definitions SET paused=false WHERE code='A34'`); }
  });
});

describe('spreadByCategory (owner 21 Dec: every category, not the same few items)', () => {
  it('takes one per category in turn, least-posted categories first', async () => {
    const { spreadByCategory } = await import('../src/handlers/marketing.js');
    const rows = [{ id: 1, category_id: 'a' }, { id: 2, category_id: 'a' }, { id: 3, category_id: 'b' }, { id: 4, category_id: 'c' }, { id: 5, category_id: 'a' }];
    expect(spreadByCategory(rows, new Map([['a', 5]]), 4).map((r) => r.id)).toEqual([3, 4, 1, 2]);
    expect(spreadByCategory(rows, new Map(), 10).map((r) => r.id)).toEqual([1, 3, 4, 2, 5]);
  });
});
