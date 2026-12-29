/**
 * Site needs and our own supplier book (owner 28 Dec 2026: "First put all agents at website"). Imports, tender sync and the
 * rule-based matching shared by the Admin API and the A37 run. No AI and no outside calls: every function here only reads
 * and writes our own database. No contact details are imported (they stay in the threads' files).
 */
import type pg from 'pg';
import { parseCsv, parseCountry, tradeOfText, needMissingFields, matchSuppliers, type MatchSupplier } from '@gacp/core';

type Q = pg.Pool | pg.PoolClient;
export const MAX_NEEDS_IMPORT = 2000;
const cut = (v: string | undefined, n: number) => { const t = String(v ?? '').trim(); return t ? t.slice(0, n) : null; };
const pick = (row: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) { const hit = Object.keys(row).find((h) => h.replace(/^\uFEFF/, '').trim().toLowerCase() === k.toLowerCase()); if (hit && row[hit]?.trim()) return row[hit]; }
  return undefined;
};
const country = (v: string | undefined) => (v ? parseCountry(v.split(/[,;/]/)[0]!) : null);

export interface ImportResult { added: number; updated: number; skipped: { row: number; reason: string }[] }

/** The threads' requirement list (requirement-list.csv). Upserts by the Record column (or the row number). */
export async function importRequirementList(db: Q, csv: string): Promise<ImportResult> {
  const rows = parseCsv(csv);
  const out: ImportResult = { added: 0, updated: 0, skipped: [] };
  if (rows.length > MAX_NEEDS_IMPORT) { out.skipped.push({ row: 0, reason: `more than ${MAX_NEEDS_IMPORT} rows` }); return out; }
  for (const [i, r] of rows.entries()) {
    const item = cut(pick(r, 'Item asked for', 'Item'), 1000);
    const record = cut(pick(r, 'Record') ?? (pick(r, 'No.', 'No') ? `row-${pick(r, 'No.', 'No')}` : undefined), 120);
    if (!item || !record) { out.skipped.push({ row: i + 2, reason: !item ? 'no item' : 'no record or row number' }); continue; }
    const f = { item, spec: cut(pick(r, 'Spec known so far', 'Spec'), 2000), quantity: cut(pick(r, 'Quantity'), 500),
      place: cut(pick(r, 'Delivery place', 'Place'), 500), date: cut(pick(r, 'Date', 'Needed by'), 200) };
    const missing = needMissingFields(f);
    const stateText = String(pick(r, 'Requirement state') ?? '').toLowerCase();
    // The list's own "Requirement complete?" column wins when it is filled: the threads judged it with the buyer's answers.
    const said = String(pick(r, 'Requirement complete?') ?? '').trim().toLowerCase();
    const complete = said ? said.startsWith('y') : missing.length === 0;
    const state = /closed|dropped|cancel/.test(stateText) ? 'closed' : complete ? 'complete' : 'open';
    const res = await db.query(`INSERT INTO site_needs (source, record, buyer_name, country_code, item, spec, quantity, place, needed_by, trade, owner_thread, state, missing)
        VALUES ('list',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (source, record) DO UPDATE SET buyer_name=EXCLUDED.buyer_name, country_code=EXCLUDED.country_code, item=EXCLUDED.item, spec=EXCLUDED.spec,
        quantity=EXCLUDED.quantity, place=EXCLUDED.place, needed_by=EXCLUDED.needed_by, trade=EXCLUDED.trade, owner_thread=EXCLUDED.owner_thread,
        state=EXCLUDED.state, missing=EXCLUDED.missing, updated_at=now()
      RETURNING (xmax = 0) AS inserted`,
      [record, cut(pick(r, 'Buyer'), 300), country(pick(r, 'Country')), f.item, f.spec, f.quantity, f.place, f.date,
        tradeOfText(f.item) ?? tradeOfText(f.spec), cut(pick(r, 'Owner thread'), 60), state, missing]);
    if (res.rows[0]?.inserted) out.added++; else out.updated++;
  }
  return out;
}

/** Our own supplier book (the "Supplier book" sheet saved as CSV). Upserts by the # column. */
export async function importSupplierBook(db: Q, csv: string): Promise<ImportResult> {
  const rows = parseCsv(csv);
  const out: ImportResult = { added: 0, updated: 0, skipped: [] };
  if (rows.length > MAX_NEEDS_IMPORT) { out.skipped.push({ row: 0, reason: `more than ${MAX_NEEDS_IMPORT} rows` }); return out; }
  for (const [i, r] of rows.entries()) {
    const no = cut(pick(r, '#', 'No.', 'No'), 40); const company = cut(pick(r, 'Company'), 300);
    const products = cut(pick(r, 'Products / grades', 'Products'), 2000);
    if (!no || !company || !products) { out.skipped.push({ row: i + 2, reason: !no ? 'no # number' : !company ? 'no company' : 'no products' }); continue; }
    const trade = cut(pick(r, 'Trade'), 200) ?? tradeOfText(`${products} ${pick(r, 'Product group') ?? ''}`);
    const res = await db.query(`INSERT INTO book_suppliers (book_no, company, products, country_code, trade, product_group, status, website)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (book_no) DO UPDATE SET company=EXCLUDED.company, products=EXCLUDED.products, country_code=EXCLUDED.country_code, trade=EXCLUDED.trade,
        product_group=EXCLUDED.product_group, status=EXCLUDED.status, website=EXCLUDED.website, updated_at=now()
      RETURNING (xmax = 0) AS inserted`,
      [no, company, products, country(pick(r, 'Country')), trade, cut(pick(r, 'Product group'), 200), cut(pick(r, 'Status'), 60), cut(pick(r, 'Website / source', 'Website'), 300)]);
    if (res.rows[0]?.inserted) out.added++; else out.updated++;
  }
  return out;
}

/** Open tenders still open for 3+ days (read under their own licences by A37) become needs; closed ones are marked closed. */
export async function syncTenderNeeds(db: Q): Promise<{ upserted: number; closed: number }> {
  const up = await db.query(`INSERT INTO site_needs (source, record, buyer_name, country_code, item, spec, needed_by, closes_at, trade, notice_url, tender_id, state, missing)
      SELECT 'tender', t.source || ':' || t.external_id, t.buyer_name, t.country_code, left(t.title, 1000), nullif(t.category, ''), to_char(t.closes_at, 'YYYY-MM-DD'),
        t.closes_at, t.trade, t.notice_url, t.id, 'open', ARRAY['spec','quantity','place']::text[]
      FROM open_tenders t
      WHERE t.closes_at > now() + interval '3 days' AND t.created_at > now() - interval '60 days'
    ON CONFLICT (source, record) DO UPDATE SET closes_at=EXCLUDED.closes_at, needed_by=EXCLUDED.needed_by, item=EXCLUDED.item, updated_at=now()
      WHERE site_needs.state <> 'closed'`);
  const closed = await db.query(`UPDATE site_needs SET state='closed', updated_at=now() WHERE source='tender' AND state <> 'closed' AND closes_at < now()`);
  return { upserted: up.rowCount ?? 0, closed: closed.rowCount ?? 0 };
}

/** Recomputes every open or complete need's top 3 suppliers. Deterministic; safe to run at any time. */
export async function rematchNeeds(db: pg.Pool): Promise<{ needs: number; matched: number; unmatched: number; takenOnly: number }> {
  const needs = (await db.query(`SELECT id, item, spec, trade, country_code FROM site_needs WHERE state <> 'closed'`)).rows;
  // DIV 28 Dec: never pick a supplier that bounced, asked for phone only or is closed. DIV 29 Dec: a supplier whose website is on
  // the outreach hold list (a team already holds it) is still shown, marked "taken" with the hold's reason, but it is never a
  // free match and never counts as matched, so nobody emails it twice.
  const rows = (await db.query(`SELECT b.id, b.products, b.trade, b.product_group, b.country_code, h.reason AS taken_by FROM book_suppliers b
      LEFT JOIN LATERAL (SELECT h.reason FROM outreach_holds h WHERE position('@' in h.target) = 0 AND b.website IS NOT NULL
          AND (lower(substring(b.website from '^(?:https?://)?(?:www\\.)?([^/:?#]+)')) = h.target OR lower(substring(b.website from '^(?:https?://)?(?:www\\.)?([^/:?#]+)')) LIKE '%.' || h.target)
          AND (h.held_until IS NULL OR h.held_until >= current_date) LIMIT 1) h ON true
      WHERE coalesce(b.status, '') !~* '(bounc|phone only|closed|do not|stop|declin)'`)).rows;
  const toSupplier = (s: any): MatchSupplier => ({ id: s.id, products: s.products, trade: s.trade, productGroup: s.product_group, country: s.country_code });
  const free = rows.filter((s) => s.taken_by == null).map(toSupplier);
  const taken = rows.filter((s) => s.taken_by != null);
  const takenSuppliers = taken.map(toSupplier); const takenBy = new Map(taken.map((s) => [s.id, String(s.taken_by)]));
  const c = await db.connect();
  let matched = 0, takenOnly = 0;
  try {
    await c.query('BEGIN');
    await c.query(`DELETE FROM site_need_matches`);
    for (const n of needs) {
      const need = { item: n.item, spec: n.spec, trade: n.trade, country: n.country_code };
      const m = matchSuppliers(need, free);
      const t = matchSuppliers(need, takenSuppliers);
      if (m.length) matched++; else if (t.length) takenOnly++;
      for (const x of m) await c.query(`INSERT INTO site_need_matches (need_id, supplier_id, score, reason) VALUES ($1,$2,$3,$4)`, [n.id, x.id, x.score, x.reason]);
      for (const x of t) await c.query(`INSERT INTO site_need_matches (need_id, supplier_id, score, reason, taken_by) VALUES ($1,$2,$3,$4,$5)`, [n.id, x.id, x.score, x.reason, takenBy.get(x.id)!.slice(0, 300)]);
    }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  return { needs: needs.length, matched, unmatched: needs.length - matched, takenOnly };
}

/** Counts for Admin and the morning email: by state, by country and by trade, and how many have a supplier. */
export async function needsSummary(db: Q) {
  const totals = (await db.query(`SELECT count(*) FILTER (WHERE state<>'closed')::int open_or_complete, count(*) FILTER (WHERE state='complete')::int complete,
      count(*) FILTER (WHERE state<>'closed' AND EXISTS (SELECT 1 FROM site_need_matches m WHERE m.need_id=n.id AND m.taken_by IS NULL))::int with_supplier,
      count(*) FILTER (WHERE state<>'closed' AND EXISTS (SELECT 1 FROM site_need_matches m WHERE m.need_id=n.id AND m.taken_by IS NOT NULL))::int with_taken_supplier,
      count(*) FILTER (WHERE state<>'closed' AND source='tender')::int from_tenders, count(*) FILTER (WHERE state<>'closed' AND source='list')::int from_list
    FROM site_needs n`)).rows[0];
  const byCountry = (await db.query(`SELECT coalesce(country_code, '??') country, count(*)::int n FROM site_needs WHERE state<>'closed' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`)).rows;
  const byTrade = (await db.query(`SELECT coalesce(trade, 'not known') trade, count(*)::int n FROM site_needs WHERE state<>'closed' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`)).rows;
  const suppliers = (await db.query(`SELECT count(*)::int n FROM book_suppliers`)).rows[0].n as number;
  return { ...totals, suppliers, byCountry, byTrade };
}
