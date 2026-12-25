/**
 * Dry run (23 Dec, coordinator for the owner): what would our top direct-sale products cost to deliver, and at what price
 * and margin would we sell them, in countries where checkout is not open yet (Singapore, Australia, Canada)?
 * Read-only towards offers: it asks the suppliers' free shipping APIs and stores only one report row in system_settings
 * ('shipping_dry_run'), which can be deleted. No offer is created, changed or published; US offers are untouched.
 */
import type pg from 'pg';
import { decideDirectSale, sumFixed, sumVariable, DEFAULT_TARGET_MARGINS, type FixedCosts, type VariableRates } from '@gacp/core';
import { shippingQuote, type ShippingQuote } from './suppliers.js';

export interface DryRunCountry {
  shipping: number | null; days: string | null; method: string | null; shipsFrom: string | null;
  price: number | null; margin: number | null; minimumMargin: number | null; note?: string;
}
export interface DryRunRow {
  slug: string; title: string; supplier: string; views30d: number; usPrice: number; usShipping: number | null;
  countries: Record<string, DryRunCountry>;
}

type Quote = (env: Record<string, string | undefined>, sourceProductId: string, country: string) => Promise<ShippingQuote | null>;

export async function shippingDryRun(db: pg.Pool, env: Record<string, string | undefined>, countries: string[], limit = 20, quote: Quote = shippingQuote): Promise<DryRunRow[]> {
  const offers = (await db.query(`SELECT o.id, o.model, c.margin_key, o.source_product_id, o.source_merchant, o.price::float price, o.shipping_price::float shipping, o.cost_breakdown, p.slug, p.title,
      coalesce((SELECT sum(v.views) FROM page_views_daily v WHERE v.path = '/p/' || p.slug AND v.day > current_date - 30), 0)::int views
    FROM offers o JOIN products p ON p.id = o.product_id LEFT JOIN categories c ON c.id = p.category_id
    WHERE o.country_code = 'US' AND o.status = 'active' AND o.model IN ('dropship','print_on_demand') AND o.price > 0 AND o.cost_breakdown ? 'fixed'
      AND o.source_product_id ~ '^(cj|printful|printify):' AND p.status = 'active'
    ORDER BY views DESC, p.featured_rank NULLS LAST, o.price LIMIT $1`, [Math.min(50, Math.max(1, limit))])).rows;
  const out: DryRunRow[] = [];
  for (const o of offers) {
    const cb = { ...(o.cost_breakdown as { fixed: FixedCosts; rates: VariableRates; targetMargin: number | null; minimumMargin: number | null }) };
    if (cb.targetMargin == null || cb.minimumMargin == null) {
      // Same rule as A15 (dynamicPricing): feed-imported offers take the margin band of their category, POD = personalised, dropship = accessories.
      const key = o.margin_key ?? (o.model === 'print_on_demand' ? 'personalised' : o.model === 'dropship' ? 'accessories' : null);
      const m = key ? DEFAULT_TARGET_MARGINS[key as string] : undefined;
      if (m) { cb.targetMargin = (m.min + m.max) / 2; cb.minimumMargin = m.min; }
    }
    const row: DryRunRow = { slug: o.slug, title: o.title, supplier: o.source_merchant, views30d: o.views, usPrice: o.price, usShipping: o.shipping, countries: {} };
    for (const c of countries) {
      let q: ShippingQuote | null = null;
      let note: string | undefined;
      try { q = await quote(env, o.source_product_id, c); } catch (e) { note = `quote failed: ${String((e as Error).message).slice(0, 120)}`; }
      if (!q) {
        row.countries[c] = { shipping: null, days: null, method: null, shipsFrom: null, price: null, margin: null, minimumMargin: cb.minimumMargin, note: note ?? 'supplier has no rate for this country' };
        continue;
      }
      if (cb.targetMargin == null || cb.minimumMargin == null) {
        row.countries[c] = { ...q, price: null, margin: null, minimumMargin: null, note: 'no margin band for this category yet' };
        continue;
      }
      const fixed = { ...cb.fixed, shipping: q.shipping };
      const d = decideDirectSale({ fixed, rates: cb.rates, targetMargin: cb.targetMargin, minimumMargin: cb.minimumMargin });
      row.countries[c] = {
        shipping: q.shipping, days: q.days, method: q.method, shipsFrom: q.shipsFrom,
        price: d.action === 'list' ? d.price : null,
        margin: d.action === 'list' ? Math.round(d.margin * 1000) / 1000 : null,
        minimumMargin: cb.minimumMargin,
        note: 'fixed costs USD ' + sumFixed(fixed).toFixed(2) + ', variable ' + (sumVariable(cb.rates) * 100).toFixed(1) + '% of price',
      };
    }
    out.push(row);
  }
  return out;
}
