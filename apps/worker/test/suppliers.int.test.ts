/** Supplier catalogue APIs (CJdropshipping, Printful, Printify) with a stubbed fetch. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, supplierItems, ensureSupplierFeed, configuredSuppliers, resetSupplierTokensForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const CJ = 'cj-key-not-real', PF = 'pf-token-not-real', PY = 'py-token-not-real';
const base: Record<string, string> = { DATABASE_URL: DB, CJ_API_KEY: CJ, PRINTFUL_API_TOKEN: PF, PRINTIFY_API_TOKEN: PY };
const cjFreightFrom: string[] = [];
let db: pg.Pool;
let cjLogins = 0;
let cjEmpty = false;
let cjGone = '', cjGoneMessage = '';
const run = (e: Record<string, string>) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: 'A06', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  process.env.CJ_QPS_DELAY_MS = '0';
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input)); const h = (init?.headers ?? {}) as Record<string, string>;
    const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
    if (u.hostname === 'developers.cjdropshipping.com') {
      if (u.pathname.endsWith('/authentication/getAccessToken')) { cjLogins++; return JSON.parse(String(init?.body)).apiKey === CJ ? json({ result: true, data: { accessToken: 'cj-access' } }) : json({ result: false, message: `bad key ${JSON.parse(String(init?.body)).apiKey}` }, 401); }
      if (h['CJ-Access-Token'] !== 'cj-access') return json({ result: false, message: 'no token' }, 401);
      if (u.pathname.endsWith('/product/myProduct/query')) return cjEmpty ? json({ result: true, data: {} }) : json({ result: true, data: { content: [{ productId: 'P1' }, { productId: 'P2' }] } });
      if (u.pathname.endsWith('/product/query')) {
        const pid = u.searchParams.get('pid');
        if (pid === cjGone) return json({ result: false, message: `${cjGoneMessage}, pid:${pid}` });
        return json({ result: true, data: { pid, productNameEn: `LED desk lamp ${pid}`, productSku: `SKU-${pid}`, bigImage: `https://cf.cjdropshipping.com/${pid}.jpg`, description: '<p>Warm <b>light</b></p>', categoryName: 'Home / Lighting',
          variants: [{ vid: `${pid}-b`, variantSellPrice: '9.50', inventories: [{ countryCode: 'CN', totalInventory: 40 }] }, { vid: `${pid}-a`, variantSellPrice: 7.25, ...(pid === 'P1' ? { inventories: [{ countryCode: 'US', totalInventory: 3 }] } : {}) }] } });
      }
      if (u.pathname.endsWith('/product/stock/queryByVid')) return json({ result: true, data: [{ countryCode: 'US', totalInventoryNum: 12 }] });
      if (u.pathname.endsWith('/logistic/freightCalculate')) {
        const b = JSON.parse(String(init?.body)); cjFreightFrom.push(`${b.products[0].vid}:${b.startCountryCode}`);
        return b.products[0].vid === 'P2-a' ? json({ result: false, message: 'no route' }, 500) : json({ result: true, data: [{ logisticName: 'CJPacket', logisticPrice: 4.1 }, { logisticName: 'USPS+', logisticPrice: '3.80', logisticAging: '3-7' }] });
      }
    }
    if (u.hostname === 'api.printful.com') {
      if (h.Authorization !== `Bearer ${PF}`) return json({ error: 'unauthorised' }, 401);
      if (u.pathname === '/store/products') return json({ result: [{ id: 11, name: 'BuySense tee' }] });
      if (u.pathname === '/store/products/11') return json({ result: { sync_product: { id: 11, name: 'BuySense tee', thumbnail_url: 'https://files.cdn.printful.com/t.png' },
        sync_variants: [{ variant_id: 4012, availability_status: 'active', files: [{ preview_url: 'https://files.cdn.printful.com/p.png' }] }] } });
      if (u.pathname === '/products/variant/4012') return json({ result: { variant: { price: '12.95' }, product: { type_name: 'T-Shirt', description: 'Soft cotton' } } });
      if (u.pathname === '/shipping/rates') return json({ result: [{ rate: '4.75', currency: 'USD' }, { rate: '8.00', currency: 'USD' }] });
    }
    if (u.hostname === 'api.printify.com') {
      if (h.Authorization !== `Bearer ${PY}`) return json({ error: 'unauthorised' }, 401);
      if (u.pathname === '/v1/shops.json') return json([{ id: 7, title: 'BuySense', sales_channel: 'custom_integration' }, { id: 8, title: 'Etsy shop', sales_channel: 'etsy' }]);
      if (u.pathname === '/v1/shops/7/products.json') return json({ data: [{ id: 'abc', title: 'Mug', description: 'Ceramic', blueprint_id: 68, print_provider_id: 1, images: [{ src: 'https://images.printify.com/m.png', is_default: true }],
        variants: [{ id: 33719, cost: 650, is_enabled: true, is_available: true }, { id: 1, cost: 100, is_enabled: false, is_available: true }] }], last_page: 1 });
      if (u.pathname === '/v1/catalog/blueprints/68/print_providers/1/shipping.json') return json({ profiles: [{ variant_ids: [33719], first_item: { cost: 699, currency: 'USD' }, countries: ['US'] }, { variant_ids: [33719], first_item: { cost: 1299, currency: 'USD' }, countries: ['REST_OF_THE_WORLD'] }] });
    }
    return new Response('not found', { status: 404 });
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

describe('Supplier APIs', () => {
  it('only suppliers with a token are configured', () => {
    expect(configuredSuppliers({ PRINTFUL_API_TOKEN: 'x' })).toEqual(['printful']);
    expect(configuredSuppliers(base)).toEqual(['cj', 'printful', 'printify']);
  });

  it('CJ: cheapest variant cost and cheapest delivery; unknown delivery stays unknown; one sign-in reused', async () => {
    const p = await supplierItems('cj', base, 'US', 0, 5);
    expect(p.total).toBe(2);
    expect(p.items[0]).toMatchObject({ sourceProductId: 'cj:P1', price: 7.25, currency: 'USD', shipping: 3.8, availability: 'in_stock', description: 'Warm light', category: 'Home > Lighting' });
    // Faster US delivery: the variant with US warehouse stock ships from the US, with the supplier's own estimate.
    expect(p.items[0]!.deliveryInfo).toBe('Ships from a US warehouse, about 3-7 days (supplier estimate)');
    expect(cjFreightFrom).toContain('P1-a:US');
    expect(p.items[1]).toMatchObject({ sourceProductId: 'cj:P2', availability: 'in_stock' }); // stock from /product/stock/queryByVid
    expect(p.items[1]!.shipping).toBeUndefined();
    const slice = await supplierItems('cj', base, 'US', 1, 1);
    expect(slice.items.map((i) => i.sourceProductId)).toEqual(['cj:P2']);
    expect(cjLogins).toBe(1);
  });

  it('CJ: a refused key is reported without echoing it', async () => {
    resetSupplierTokensForTests();
    await expect(supplierItems('cj', { CJ_API_KEY: 'wrong-key-123' }, 'US')).rejects.toThrow(/\*\*\*/);
    await expect(supplierItems('cj', { CJ_API_KEY: 'wrong-key-123' }, 'US')).rejects.not.toThrow(/wrong-key-123/);
    resetSupplierTokensForTests();
  });

  it('Printful: catalogue base cost and cheapest shipping rate', async () => {
    const p = await supplierItems('printful', base, 'US');
    expect(p.items).toEqual([expect.objectContaining({ sourceProductId: 'printful:11', price: 12.95, shipping: 4.75, category: 'T-Shirt', imageUrl: 'https://files.cdn.printful.com/p.png' })]);
  });

  it('Printify: picks the API shop, enabled variant cost in dollars, country or rest-of-world shipping', async () => {
    expect((await supplierItems('printify', base, 'US')).items[0]).toMatchObject({ sourceProductId: 'printify:abc', price: 6.5, shipping: 6.99 });
    expect((await supplierItems('printify', base, 'DE')).items[0]!.shipping).toBe(12.99);
    expect((await supplierItems('printify', { ...base, PRINTIFY_SHOP_ID: '9' }, 'US').catch((e) => e.message))).toMatch(/404/);
  });

  // Direct sales go live only with real payments: PayPal live keys and the live switch.
  const liveEnv = (): Record<string, string> => ({ ...base, DROPSHIPPING_ENABLED: 'true', PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_ENV: 'live', PAYPAL_LIVE_ENABLED: 'true' });
  it('A06 imports supplier feeds only while DROPSHIPPING_ENABLED=true; offers carry cost, price waits for A15', async () => {
    const cj = await ensureSupplierFeed(db, 'cj', 'US');
    expect(cj.created).toBe(true);
    expect((await ensureSupplierFeed(db, 'cj', 'US')).created).toBe(false);
    await ensureSupplierFeed(db, 'printify', 'US');
    const sup = (await db.query(`SELECT status, api_available, ordering_verified, ships_to FROM suppliers WHERE name='CJdropshipping'`)).rows[0];
    expect(sup).toMatchObject({ status: 'verified', api_available: true, ordering_verified: false });

    const off = await run(base);
    expect(off.feeds).toBe(0);

    const r = await run({ ...base, DROPSHIPPING_ENABLED: 'true' });
    expect(r.results.map((x: any) => x.feed).sort()).toEqual(['CJdropshipping API → US', 'Printify API → US']);
    const offers = (await db.query(`SELECT o.model, o.price::float price, o.shipping_price::float ship, o.cost_breakdown FROM offers o ORDER BY o.shipping_price NULLS LAST`)).rows;
    expect(offers).toHaveLength(3);
    expect(offers.every((o) => o.price === 0)).toBe(true);
    expect(offers.find((o) => o.model === 'print_on_demand')!.cost_breakdown.fixed.supplierCost).toBe(6.5);
    // CJ P2: delivery unknown, so it is costed over the flat US estimate (17 Dec) and marked as estimated.
    expect(offers.filter((o) => o.cost_breakdown == null)).toHaveLength(0);
    expect(offers.filter((o) => o.cost_breakdown?.shippingEstimated && o.cost_breakdown.fixed.shipping === 12)).toHaveLength(1);

    // a completed pass waits 6 hours before the next one
    expect((await run({ ...base, DROPSHIPPING_ENABLED: 'true' })).feeds).toBe(0);
  });

  it('A09 keeps supplier offers off the storefront until the direct-sale gate is open', async () => {
    await db.query(`UPDATE products SET status='active'`);
    await db.query(`UPDATE offers SET price=20, min_price=15 WHERE cost_breakdown IS NOT NULL`);
    const job = (e: Record<string, string>) => processJob(db, e, { id: `v-${Math.random()}`, data: { agentCode: 'A09', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
    const closed = await job({ ...base, DROPSHIPPING_ENABLED: 'true' });
    expect(closed.offersActivated?.direct ?? 0).toBe(0);
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE status='active'`)).rows[0].n).toBe(0);
    // an offer that was live is withdrawn while the gate is closed
    await db.query(`UPDATE offers SET status='active' WHERE cost_breakdown IS NOT NULL`);
    await job({ ...base, DROPSHIPPING_ENABLED: 'true' });
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE status='active'`)).rows[0].n).toBe(0);
    await db.query(`UPDATE system_settings SET value='{"supplierOrderingVerified":true,"returnResponsibilityEstablished":true,"taxRequirementsAddressed":true,"fundingLimitsConfigured":true,"maxOrderValueUsd":200}' WHERE key='direct_sale_readiness'`);
    // A published product that A14 marked out_of_stock while its offers waited still comes back once the gate opens.
    await db.query(`UPDATE products SET status='out_of_stock', published_at=now() WHERE id IN (SELECT product_id FROM offers WHERE cost_breakdown IS NOT NULL LIMIT 1)`);
    await job(liveEnv());
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE status='active'`)).rows[0].n).toBe(3);
  });

  it('pipeline: imported supplier products get a category (A10), a price (A15) and go live (A09) once the gate is open', async () => {
    await db.query(`UPDATE offers SET price=0, min_price=NULL, status='pending'`);
    await db.query(`UPDATE products SET status='research', category_id=NULL`);
    const job = (code: string) => processJob(db, liveEnv(), { id: `p-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
    const a10 = await job('A10');
    expect(a10.assigned).toBe(3);
    const cats = (await db.query(`SELECT p.title, c.name FROM products p JOIN categories c ON c.id=p.category_id ORDER BY p.title`)).rows;
    expect(cats.find((r) => r.title.startsWith('LED desk lamp'))!.name).toBe('Lighting');
    expect(cats.find((r) => r.title === 'Mug')!.name).toBe('Cookware');
    const a15 = await job('A15');
    expect(a15.repriced).toBe(3); // the CJ item with unknown delivery cost is priced over the flat estimate
    const priced = (await db.query(`SELECT price::float price, (cost_breakdown->'fixed'->>'supplierCost')::float cost, shipping_price::float ship FROM offers WHERE price > 0`)).rows;
    expect(priced.every((o) => o.price > o.cost + o.ship)).toBe(true);
    const a09 = await job('A09');
    expect(a09.threshold).toBe(40);
    expect(a09.offersActivated.direct).toBe(3);
    const live = (await db.query(`SELECT p.title FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' WHERE p.status='active' ORDER BY 1`)).rows.map((r) => r.title);
    expect(live).toEqual(['LED desk lamp P1', 'LED desk lamp P2', 'Mug']);
  });

  it('owner "make all products live": own products priced above their floor go live even below the score threshold; unpriced ones do not', async () => {
    await db.query(`UPDATE business_targets SET value='99' WHERE key='publish_threshold'`);
    try {
      await db.query(`UPDATE products SET status='research'`);
      await db.query(`UPDATE offers SET status='pending'`);
      await db.query(`INSERT INTO product_images (product_id, url, usage_rights) SELECT id, 'https://img.test/' || id || '.jpg', 'supplier' FROM products p
        WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)`);
      const r = await processJob(db, liveEnv(), { id: `o-${Math.random()}`, data: { agentCode: 'A09', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as any;
      expect(r.ownProductsPublishedByOwnerDecision).toBe(3);
      const live = (await db.query(`SELECT p.title FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' WHERE p.status='active' ORDER BY 1`)).rows.map((x) => x.title);
      expect(live).toEqual(['LED desk lamp P1', 'LED desk lamp P2', 'Mug']);
    } finally { await db.query(`UPDATE business_targets SET value='40' WHERE key='publish_threshold'`); }
  });

  it('A14 keeps a supplier offer live while the supplier confirmed it recently, even if its price was set long ago', async () => {
    await db.query(`UPDATE offers SET status='active', price_observed_at=now() - interval '5 days', last_verified_at=now() - interval '2 hours' WHERE price > 0`);
    const job = processJob(db, liveEnv(), { id: `i-${Math.random()}`, data: { agentCode: 'A14', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
    expect((await job).offersMarkedStale).toBe(0);
    await db.query(`UPDATE offers SET last_verified_at=now() - interval '3 days' WHERE price > 0`);
    const again = await (processJob(db, liveEnv(), { id: `i-${Math.random()}`, data: { agentCode: 'A14', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>);
    expect(again.offersMarkedStale).toBeGreaterThan(0);
    await db.query(`UPDATE offers SET status='active', last_verified_at=now(), price_observed_at=now() WHERE price > 0`);
  });

  it('A14 watches products of the running Meta ad and raises one urgent action when one changes price or goes off sale', async () => {
    const a14 = () => processJob(db, liveEnv(), { id: `w-${Math.random()}`, data: { agentCode: 'A14', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
    const p = (await db.query(`SELECT p.id, p.slug FROM products p JOIN offers o ON o.product_id=p.id WHERE o.status='active' AND o.price > 0 AND o.country_code='US' AND o.model IN ('dropship','print_on_demand') LIMIT 1`)).rows[0];
    await db.query(`UPDATE products SET status='active', slug=slug || '-ad12345a' WHERE id=$1`, [p.id]);
    await db.query(`UPDATE system_settings SET value = jsonb_build_object('ad','AD1','slugSuffixes',jsonb_build_array('ad12345a'),'baseline','{}'::jsonb) WHERE key='ads_watch'`);
    // 24 Dec: with no ad delivery in 3 days there is no running ad; nothing is raised and old actions close.
    await db.query(`INSERT INTO owner_actions (kind, service, urgency, title, reason, recommended_response, dedupe_key, created_by) VALUES ('risk','meta_ads','urgent','A product in the running Meta ad changed','old','swap','adwatch:old','A14')`);
    const idle = await a14();
    expect(JSON.stringify(idle)).toContain('no ad delivery in 3 days');
    expect((await db.query(`SELECT status FROM owner_actions WHERE dedupe_key='adwatch:old'`)).rows[0].status).toBe('done');
    await db.query(`INSERT INTO ad_spend_daily (day, platform, spend, currency_code, impressions) VALUES (current_date, 'meta', 10, 'INR', 120) ON CONFLICT (day, platform) DO UPDATE SET impressions=120`);
    const first = await a14();
    expect(first.adWatch).toMatchObject({ watched: 1, problems: [] });
    await db.query(`UPDATE offers SET price = price + 1 WHERE product_id=$1`, [p.id]);
    const second = await a14();
    expect(second.adWatch.problems[0]).toMatch(/price changed/);
    expect((await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key LIKE 'adwatch:%price changed%'`)).rowCount).toBe(1);
    await db.query(`UPDATE offers SET price = price - 1 WHERE product_id=$1`, [p.id]);
    await db.query(`UPDATE products SET slug=$2 WHERE id=$1`, [p.id, p.slug]);
  });

  it('a feed marks stale only offers it imported itself, not another feed of the same merchant', async () => {
    const { markUnseenOffersStale } = await import('@gacp/db');
    const f = (await db.query(`SELECT * FROM product_feeds WHERE name='Printify API → US'`)).rows[0];
    const twin = (await db.query(`INSERT INTO product_feeds (name, merchant_name, supplier_id, model, format, url, country_code, default_currency, usage_authorisation, source)
      VALUES ('Printify twin','Printify',$1,'print_on_demand','json','https://api.printify.com/v1/shops','US','USD','test twin feed','api:printify') RETURNING *`, [f.supplier_id])).rows[0];
    expect(await markUnseenOffersStale(db, twin, new Date(Date.now() + 60_000))).toBe(0);
    expect(await markUnseenOffersStale(db, f, new Date(Date.now() + 60_000))).toBe(1);
  });

  it('24 Dec: an empty CJ answer never takes our CJ items off sale, and the list is read again after 30 minutes, not 6 hours', async () => {
    const e = { ...base, DROPSHIPPING_ENABLED: 'true' };
    const cj = async () => (await db.query(`SELECT last_status, resume_offset FROM product_feeds WHERE source='api:cj'`)).rows[0];
    const cjOffers = async () => (await db.query(`SELECT o.status::text s, o.availability::text a FROM offers o JOIN import_batches b ON b.id=o.import_batch_id JOIN product_feeds f ON f.id=b.feed_id WHERE f.source='api:cj' ORDER BY o.id`)).rows;
    await db.query(`UPDATE product_feeds SET enabled=(source='api:cj')`);
    await db.query(`UPDATE offers SET status='active', last_verified_at=now() - interval '7 hours'`);
    const before = await cjOffers();
    expect(before).toHaveLength(2);
    const age = (t: string) => db.query(`UPDATE product_feeds SET last_run_at=now() - $1::interval WHERE source='api:cj'`, [t]);
    try {
      cjEmpty = true; await age('7 hours');
      expect((await run(e)).results[0].error).toMatch(/empty product list/);
      expect(await cjOffers()).toEqual(before);
      expect((await cj()).last_status).toMatch(/^failed: .*empty product list/);
      expect((await run(e)).feeds).toBe(0); // not hammered: waits 30 minutes
      cjEmpty = false; await age('31 minutes');
      expect((await run(e)).results[0]).toMatchObject({ rows: 2 });
      expect((await cj()).last_status).toBe('ok: 2 rows, pass complete');
      await age('31 minutes');
      expect((await run(e)).feeds).toBe(0); // a real complete pass still waits 6 hours
      // The state the live site was left in on 24 Dec: an empty pass recorded as complete is read again too.
      await db.query(`UPDATE product_feeds SET last_status='ok: 0 rows, pass complete' WHERE source='api:cj'`);
      expect((await run(e)).results[0]).toMatchObject({ rows: 2 });
    } finally { cjEmpty = false; }
  });

  it('S8.1 a product CJ has withdrawn comes off sale and the rest of the import carries on; other refusals still fail the run', async () => {
    const env = { ...base, DROPSHIPPING_ENABLED: 'true' };
    const again = () => db.query(`UPDATE product_feeds SET last_run_at=NULL, resume_offset=0`);
    const state = async () => (await db.query(`SELECT source_product_id id, status FROM offers WHERE source_product_id LIKE 'cj:%' ORDER BY 1`)).rows;
    const cjRow = (r: any) => r.results.find((x: any) => x.feed === 'CJdropshipping API → US');
    await db.query(`UPDATE offers SET status='active', availability='in_stock' WHERE source_product_id LIKE 'cj:%'`);
    try {
      cjGone = 'P1'; cjGoneMessage = 'Too many requests'; await again();
      expect(cjRow(await run(env)).error).toMatch(/Too many requests/);
      expect((await state()).every((o) => o.status === 'active')).toBe(true);
      cjGoneMessage = 'Product has been removed from shelves'; await again();
      expect(cjRow(await run(env))).toMatchObject({ rows: 1, total: 2, withdrawn: 1 });
      const after = await state();
      expect(after.find((o) => o.id === 'cj:P1')!.status).toBe('stale');
      expect(after.find((o) => o.id === 'cj:P2')!.status).not.toBe('stale');
    } finally { cjGone = ''; }
  });
});
