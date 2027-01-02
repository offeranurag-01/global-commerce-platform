/**
 * D22g (coordinator 23 Dec 2026, owner's supplier sign-up goal): supplier emails lead with real, current demand in the
 * supplier's trade instead of a generic "we'd like to sell your products" pitch.
 *
 * Honesty rules:
 * - A "request" is only a confirmed business RFQ, an open public tender (closing 3+ days from now) or an "asked now"
 *   buyer lead. Only these are worded "Buyers are asking for X" and counted on the /supplier page.
 * - A contract a buyer just won (need_level 'awarded') is a buying sign, not a request: worded "We're sourcing X for
 *   <country>", never counted.
 * - No buyer names, ever. A public tender says so and links the notice so the supplier can check it.
 */
import { WORLD_COUNTRIES, excludedTrade, notTestRequestSql, hideContacts } from '@gacp/core';
import type { AgentContext } from '../context.js';
import { topicWords } from './buyer-outreach.js';

export type DemandKind = 'rfq' | 'tender' | 'asked' | 'sourcing';
export interface Demand { kind: DemandKind; item: string; quantity: string | null; country: string | null; noticeUrl: string | null; words: string[] }

// Words too broad to tie a supplier to a request ("supply of equipment" is not a reason to email every equipment maker).
const WEAK = new Set(['supply', 'suppli', 'equipment', 'material', 'general', 'goods', 'other', 'item', 'system', 'work', 'manufacturing', 'manufacturer', 'wholesale', 'retail', 'trade', 'trading', 'store', 'shop', 'service', 'provision', 'purchase', 'procurement', 'tender', 'contract', 'framework', 'agreement', 'various', 'related', 'accessorie', 'part', 'unit', 'solution', 'industrial', 'commercial', 'misc', 'miscellaneou', 'delivery', 'installation', 'maintenance', 'repair', 'year', 'annual', 'lot', 'package', 'request', 'quotation', 'price', 'new', 'used', 'high', 'quality', 'standard']);
const keyWords = (t: string) => topicWords(t).filter((w) => !WEAK.has(w));
const countryName = (c: unknown) => WORLD_COUNTRIES.find(([x]) => x === String(c ?? '').toUpperCase())?.[1] ?? null;
const clean = (t: unknown, max = 90) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[.,;:\s]+$/, '');
const httpsUrl = (u: unknown) => { try { const x = new URL(String(u)); return x.protocol === 'https:' ? x.toString() : null; } catch { return null; } };

/** Open demand of the last 30 days, newest first: requests before buying signs. */
export async function openDemand(db: AgentContext['db'], limit = 400): Promise<Demand[]> {
  const out: Demand[] = [];
  const add = (kind: DemandKind, item: unknown, quantity: unknown, country: unknown, url: unknown) => {
    const it = clean(item);
    const words = keyWords(it);
    if (!it || !words.length || excludedTrade(it)) return;
    out.push({ kind, item: it.toLowerCase(), quantity: quantity == null || quantity === '' ? null : clean(quantity, 40), country: countryName(country), noticeUrl: kind === 'tender' ? httpsUrl(url) : null, words });
  };
  for (const r of (await db.query(`SELECT request_text, company, quantity, country_code FROM shopping_requests
      WHERE kind='business' AND archived_at IS NULL AND confirmed_at IS NOT NULL AND expires_at > now() AND created_at > now() - interval '30 days' AND ${notTestRequestSql()}
      ORDER BY created_at DESC LIMIT $1`, [limit])).rows) add('rfq', hideContacts(String(r.request_text), r.company), r.quantity, r.country_code, null);
  for (const r of (await db.query(`SELECT coalesce(nullif(category, ''), title) item, title, country_code, notice_url FROM open_tenders
      WHERE status <> 'skipped' AND closes_at > now() + interval '3 days' AND created_at > now() - interval '30 days'
      ORDER BY created_at DESC LIMIT $1`, [limit])).rows) add('tender', String(r.item).length <= 80 ? r.item : r.title, null, r.country_code, r.notice_url);
  for (const r of (await db.query(`SELECT need_level, need_product, need_quantity, country_code FROM buyer_prospects
      WHERE need_level IN ('asked','awarded') AND need_product IS NOT NULL AND status <> 'not_suitable' AND tender_id IS NULL
        AND coalesce(need_seen_on, created_at::date) > now() - interval '30 days'
      ORDER BY (need_level='asked') DESC, created_at DESC LIMIT $1`, [limit])).rows)
    add(r.need_level === 'asked' ? 'asked' : 'sourcing', r.need_product, r.need_quantity, r.country_code, null);
  return out;
}

/** Counted on /supplier: requests only, never buying signs. */
export const isRequest = (d: Demand) => d.kind !== 'sourcing';

/** The best open demand for a supplier's categories: a shared product word, requests first. */
export function demandFor(demand: Demand[], categories: string[]): Demand | null {
  const mine = new Set(keyWords(categories.join(' ')));
  if (!mine.size) return null;
  const hits = demand.filter((d) => d.words.some((w) => mine.has(w)));
  return hits.find(isRequest) ?? hits[0] ?? null;
}
