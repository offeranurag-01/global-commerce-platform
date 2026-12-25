/**
 * Shop checkout outside the US (24 Dec 2026, owner: "Singapore canada .. go ahead").
 * Checkout only sells an offer whose country_code is the shopper's country, and every own (supplier) offer was priced for US
 * delivery. For each country the owner opened (countries.direct_sales_enabled, never US or India), this creates or refreshes
 * one offer per top own product from the supplier's real freight quote to that country, from the same calculation as the
 * 23 Dec shipping dry run: same supplier cost, same margin band, the real shipping cost and the supplier's delivery estimate.
 * Products the supplier can't ship there, or can't ship at a positive margin, get no sellable offer.
 * No US offer or US price is touched. Run by A15 (dynamic pricing), which then keeps the prices current.
 */
import type pg from 'pg';
import { decideDirectSale, DEFAULT_TARGET_MARGINS, countryName, type FixedCosts, type VariableRates } from '@gacp/core';
import { shippingQuote, type ShippingQuote } from './suppliers.js';

type Quote = (env: Record<string, string | undefined>, sourceProductId: string, country: string) => Promise<ShippingQuote | null>;
interface Cb { fixed: FixedCosts; rates: VariableRates; targetMargin: number | null; minimumMargin: number | null; [k: string]: unknown }

export interface CountryOfferStats {
  countries: string[]; quoted: number; listed: number; noRate: number; unprofitable: number; errors: number;
  costsSynced: number; closedWithUsOffer: number; closedCountryOff: number;
}

/** Countries whose own-product checkout is open outside the US. India pays through BillDesk, not built yet, so it is never included. */
export async function openShopCountries(db: pg.Pool): Promise<string[]> {
  return (await db.query(`SELECT code FROM countries WHERE direct_sales_enabled AND code NOT IN ('US','IN') ORDER BY code`)).rows.map((r) => r.code as string);
}

export function countryDeliveryInfo(q: ShippingQuote, country: string): string {
  const from = q.shipsFrom === country ? `Ships from a warehouse in ${countryName(country)}` : q.shipsFrom === 'Printful' || q.shipsFrom === 'Printify' ? `Made to order and shipped by ${q.shipsFrom}` : 'Ships from the supplier abroad';
  return `${from}${q.days ? `, about ${q.days} days (supplier estimate)` : ''}`.slice(0, 200);
}

function bands(cb: Cb, marginKey: string | null, model: string): Cb {
  if (cb.targetMargin != null && cb.minimumMargin != null) return cb;
  const key = marginKey ?? (model === 'print_on_demand' ? 'personalised' : model === 'dropship' ? 'accessories' : null);
  const m = key ? DEFAULT_TARGET_MARGINS[key] : undefined;
  return m ? { ...cb, targetMargin: (m.min + m.max) / 2, minimumMargin: m.min } : cb;
}

export async function syncCountryOffers(db: pg.Pool, env: Record<string, string | undefined>,
  opts: { maxQuotes?: number; products?: number; maxMs?: number; quote?: Quote } = {}): Promise<CountryOfferStats> {
  const quote = opts.quote ?? shippingQuote;
  const maxQuotes = Math.max(0, opts.maxQuotes ?? Number(env.COUNTRY_OFFER_QUOTES_PER_RUN ?? 60));
  const topN = Math.min(300, Math.max(1, opts.products ?? Number(env.COUNTRY_OFFER_PRODUCTS ?? 200)));
  // One quote takes about 3 seconds (two supplier calls a second apart). Stop well inside the tick's lease; the next run carries on.
  const maxMs = Math.max(0, opts.maxMs ?? Number(env.COUNTRY_OFFER_MAX_MS ?? 200_000));
  // A price far above the US one would never sell: delivery that costs that much stays closed (default: at most 1.5x the US price).
  const maxRatio = Math.max(1, Number(env.COUNTRY_OFFER_MAX_PRICE_RATIO ?? 1.5));
  const countries = await openShopCountries(db);
  const st: CountryOfferStats = { countries, quoted: 0, listed: 0, noRate: 0, unprofitable: 0, errors: 0, costsSynced: 0, closedWithUsOffer: 0, closedCountryOff: 0 };

  // A country switched off again: its own-product offers stop showing at once (checkout already refuses them).
  st.closedCountryOff = (await db.query(`UPDATE offers o SET status='stale' FROM countries c
      WHERE c.code=o.country_code AND NOT c.direct_sales_enabled AND o.country_code NOT IN ('US','IN')
        AND o.model IN ('dropship','print_on_demand') AND o.status IN ('active','pending') AND o.cost_breakdown ? 'country_offer' RETURNING o.id`)).rowCount ?? 0;
  if (!countries.length) return st;

  // Follow the US offer: when the supplier sync says it is gone or out of stock, the country offer closes too.
  st.closedWithUsOffer = (await db.query(`UPDATE offers c SET status='stale', availability=u.availability FROM offers u
      WHERE c.cost_breakdown ? 'country_offer' AND c.country_code <> 'US' AND u.country_code='US'
        AND u.source_merchant=c.source_merchant AND u.source_product_id=c.source_product_id
        AND c.status IN ('active','pending') AND (u.status NOT IN ('active','pending') OR u.availability <> 'in_stock') RETURNING c.id`)).rowCount ?? 0;
  // Cheap step every run, no API call: the supplier cost and stock come from the US offer's latest supplier sync.
  st.costsSynced = (await db.query(`UPDATE offers c SET availability=u.availability,
        cost_breakdown=jsonb_set(c.cost_breakdown, '{fixed,supplierCost}', u.cost_breakdown->'fixed'->'supplierCost')
      FROM offers u WHERE c.cost_breakdown ? 'country_offer' AND c.country_code <> 'US' AND u.country_code='US'
        AND u.source_merchant=c.source_merchant AND u.source_product_id=c.source_product_id AND u.cost_breakdown ? 'fixed'
        AND (c.cost_breakdown->'fixed'->'supplierCost' IS DISTINCT FROM u.cost_breakdown->'fixed'->'supplierCost' OR c.availability IS DISTINCT FROM u.availability)
      RETURNING c.id`)).rowCount ?? 0;

  // Freight quotes (CJ allows 1 request a second): offers on sale whose quote is about to expire (48 h) first,
  // then products never quoted for the country, then the rest. A product the supplier can't ship there is asked again weekly.
  const todo = (await db.query(`WITH top AS (
        SELECT u.*, c.margin_key, p.slug,
          coalesce((SELECT sum(v.views) FROM page_views_daily v WHERE v.path = '/p/' || p.slug AND v.day > current_date - 30), 0) views
        FROM offers u JOIN products p ON p.id=u.product_id LEFT JOIN categories c ON c.id=p.category_id
        WHERE u.country_code='US' AND u.status='active' AND u.availability='in_stock' AND u.model IN ('dropship','print_on_demand')
          AND u.price > 0 AND u.cost_breakdown ? 'fixed' AND u.source_product_id ~ '^(cj|printful|printify):' AND p.status='active' AND NOT u.is_synthetic
        ORDER BY views DESC, p.featured_rank NULLS LAST, u.price LIMIT $2)
      SELECT t.id us_id, t.price::float us_price, t.product_id, t.variant_id, t.model, t.merchant_id, t.supplier_id, t.source_merchant, t.source_product_id, t.source_url,
             t.permitted_usage, t.commercial_rights, t.attribution, t.cost_breakdown, t.margin_key, k.code country, x.last_verified_at
        FROM top t CROSS JOIN unnest($1::text[]) k(code)
        LEFT JOIN offers x ON x.source_merchant=t.source_merchant AND x.source_product_id=t.source_product_id AND x.country_code=k.code
       WHERE x.id IS NULL OR x.last_verified_at IS NULL OR x.last_verified_at < now() - CASE WHEN x.status='disabled' THEN interval '7 days' ELSE interval '20 hours' END
       ORDER BY (x.status IN ('active','pending') AND x.last_verified_at < now() - interval '34 hours') DESC NULLS LAST, x.last_verified_at NULLS FIRST, t.views DESC LIMIT $3`, [countries, topN, maxQuotes])).rows;

  const started = Date.now();
  for (const r of todo) {
    if (Date.now() - started >= maxMs) break;
    let q: ShippingQuote | null = null;
    try { q = await quote(env, r.source_product_id, r.country); st.quoted++; } catch { st.errors++; continue; }
    const usCb = bands(r.cost_breakdown as Cb, r.margin_key, r.model);
    const d = q && q.currency === 'USD' && usCb.targetMargin != null && usCb.minimumMargin != null
      ? decideDirectSale({ fixed: { ...usCb.fixed, shipping: q.shipping }, rates: usCb.rates, targetMargin: usCb.targetMargin, minimumMargin: usCb.minimumMargin })
      : null;
    const tooDear = !!d && d.action === 'list' && d.price > r.us_price * maxRatio;
    if (!q || !d || d.action !== 'list' || tooDear) {
      if (!q) st.noRate++; else st.unprofitable++;
      // Remember the check so the next run moves on to other products; never sellable (price 0, no costs, disabled).
      await db.query(`INSERT INTO offers (product_id, variant_id, model, merchant_id, supplier_id, country_code, currency_code, price, availability, status,
            source_merchant, source_product_id, source_url, last_verified_at, permitted_usage, commercial_rights, attribution, delivery_info)
          VALUES ($1,$2,$3,$4,$5,$6,'USD',0,'unknown','disabled',$7,$8,$9,now(),$10,$11,$12,$13)
          ON CONFLICT (source_merchant, source_product_id, country_code) DO UPDATE SET status='disabled', availability='unknown', last_verified_at=now(), delivery_info=EXCLUDED.delivery_info`,
        [r.product_id, r.variant_id, r.model, r.merchant_id, r.supplier_id, r.country, r.source_merchant, r.source_product_id, r.source_url,
         r.permitted_usage, r.commercial_rights, r.attribution, !q ? 'Not sold here: the supplier has no delivery rate' : tooDear ? 'Not sold here: delivery costs too much for this item' : 'Not sold here: delivery would cost more than the margin allows']);
      continue;
    }
    const cb = { ...usCb, fixed: { ...usCb.fixed, shipping: q.shipping }, country_offer: { country: r.country, method: q.method, shipsFrom: q.shipsFrom, days: q.days, quotedAt: new Date().toISOString() } };
    // Price from the same rule A15 uses; A15 keeps it current from here. The price includes delivery, like every own US offer.
    await db.query(`INSERT INTO offers (product_id, variant_id, model, merchant_id, supplier_id, country_code, currency_code, price, min_price, shipping_price, delivery_info,
          availability, status, source_merchant, source_product_id, source_url, last_verified_at, freshness_ttl, permitted_usage, commercial_rights, attribution, cost_breakdown)
        VALUES ($1,$2,$3,$4,$5,$6,'USD',$7,$7,$8,$9,'in_stock','pending',$10,$11,$12,now(),interval '48 hours',$13,$14,$15,$16)
        ON CONFLICT (source_merchant, source_product_id, country_code) DO UPDATE SET cost_breakdown=EXCLUDED.cost_breakdown, shipping_price=EXCLUDED.shipping_price,
          delivery_info=EXCLUDED.delivery_info, availability='in_stock', last_verified_at=now(), freshness_ttl=interval '48 hours',
          price=CASE WHEN offers.price > 0 AND offers.cost_breakdown ? 'country_offer' THEN offers.price ELSE EXCLUDED.price END,
          min_price=CASE WHEN offers.price > 0 AND offers.cost_breakdown ? 'country_offer' THEN offers.min_price ELSE EXCLUDED.min_price END,
          status=CASE WHEN offers.status IN ('stale','disabled') THEN 'pending' ELSE offers.status END`,
      [r.product_id, r.variant_id, r.model, r.merchant_id, r.supplier_id, r.country, d.price, q.shipping, countryDeliveryInfo(q, r.country),
       r.source_merchant, r.source_product_id, r.source_url, r.permitted_usage, r.commercial_rights, r.attribution, JSON.stringify(cb)]);
    st.listed++;
  }
  return st;
}
