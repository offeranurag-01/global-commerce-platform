/**
 * A64 Private Buyer Pages (B2, 29 Dec 2026; owner 10:39 AM IST: "also lets start private buyers and sellers search as tenders
 * will be difficult to get"; coordinator: the main work). Reads the company purchasing, vendor and "what we buy" pages that
 * the teams listed (Admin import), within robots.txt, at most once a week each, and saves the needs a page names as site needs.
 * Reading uses Claude Haiku 5.5 (about USD 0.0005 a page); an unchanged page is not read again by the model. A need is kept
 * only with a sentence that is really on the page. Nobody is emailed from here; the teams see the needs in Admin → Needs.
 */
import { checkPageNeeds, compareReadings, pagePrompt, pageText, PAGE_SYSTEM, type PageNeed } from '@gacp/core';
import { duePurchasePages, llmComplete, LlmBudgetError, parseJsonFromText, rematchNeeds, savePageReading, type LlmModelChoice } from '@gacp/db';
import { createHash } from 'node:crypto';
import type { AgentContext } from '../context.js';
import { crawlerGet, robotsAllows } from './company-crawler.js';

export const PAGE_MODEL: LlmModelChoice = 'claude-haiku-5-5';
export const PAGES_PER_RUN = 40;
const TIME_BOX_MS = 8 * 60_000;

type Fetched = { ok: true; text: string; hash: string } | { ok: false; status: string; state?: 'blocked' | 'gone' };

/** Robots-checked download of one page, as plain text. */
export async function fetchPage(url: string): Promise<Fetched> {
  let u: URL; try { u = new URL(url); } catch { return { ok: false, status: 'bad url', state: 'gone' }; }
  const robots = await crawlerGet(`${u.protocol}//${u.host}/robots.txt`, 200_000);
  const robotsTxt = robots && robots.status < 400 ? robots.text : '';
  if (robotsTxt && !robotsAllows(robotsTxt, u.pathname || '/')) return { ok: false, status: 'robots.txt disallows', state: 'blocked' };
  const page = await crawlerGet(url);
  if (!page) return { ok: false, status: 'not reachable' };
  if (page.status === 404 || page.status === 410) return { ok: false, status: `HTTP ${page.status}`, state: 'gone' };
  // 401/403: the site refuses us. Never work around it; mark it blocked so it isn't tried every week.
  if (page.status === 401 || page.status === 403) return { ok: false, status: `HTTP ${page.status} (access refused)`, state: 'blocked' };
  if (page.status >= 400) return { ok: false, status: `HTTP ${page.status}` };
  const text = pageText(page.text);
  if (text.length < 80) return { ok: false, status: 'no readable text' };
  return { ok: true, text, hash: createHash('sha256').update(text).digest('hex').slice(0, 32) };
}

async function readNeeds(ctx: AgentContext, p: { url: string; company: string | null; country_code: string | null }, text: string, model: LlmModelChoice) {
  const res = await llmComplete(ctx.db, ctx.env, 'A64', { runId: ctx.runId, model, effort: 'low', maxTokens: 2000, system: PAGE_SYSTEM,
    prompt: pagePrompt({ url: p.url, company: p.company, country: p.country_code }, text) });
  return { ...checkPageNeeds(parseJsonFromText(res.text), text), costUsd: res.costUsd };
}

/** Owner/coordinator quality test: the same pages read by Haiku and by Opus, nothing saved. Result kept in system_settings. */
async function compareRun(ctx: AgentContext, urls: string[]) {
  const pages: Record<string, unknown>[] = []; let cost = 0, agreeItem = 0, agreeQty = 0, items = 0, haikuOnly = 0, opusOnly = 0;
  for (const url of urls.slice(0, 20)) {
    const f = await fetchPage(url);
    if (!f.ok) { pages.push({ url, status: f.status }); continue; }
    const p = { url, company: null, country_code: null };
    const h = await readNeeds(ctx, p, f.text, 'claude-haiku-5-5');
    const o = await readNeeds(ctx, p, f.text, 'claude-opus-5-5');
    cost += h.costUsd + o.costUsd;
    const c = compareReadings(h.needs, o.needs);
    items += c.items; agreeItem += c.agreeItem; agreeQty += c.agreeQuantity; haikuOnly += c.onlyA.length; opusOnly += c.onlyB.length;
    pages.push({ url, haiku: h.needs.map(brief), opus: o.needs.map(brief), haikuDropped: h.dropped, opusDropped: o.dropped, ...c });
  }
  const result = { at: new Date().toISOString(), pages: pages.length, items, agreeItem, agreeQuantity: agreeQty, haikuOnly, opusOnly, costUsd: Number(cost.toFixed(4)), detail: pages };
  await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('private_pages_compare_result', $1::jsonb)
    ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(result)]);
  await ctx.db.query(`DELETE FROM system_settings WHERE key='private_pages_compare'`);
  return { compare: { pages: pages.length, items, agreeItem, agreeQuantity: agreeQty, costUsd: result.costUsd } };
}
const brief = (n: PageNeed) => ({ item: n.item, quantity: n.quantity, spec: n.spec, place: n.place, date: n.date });

export async function privateBuyerPages(ctx: AgentContext): Promise<Record<string, unknown>> {
  const settings = Object.fromEntries((await ctx.db.query(`SELECT key, value FROM system_settings WHERE key IN ('private_pages','private_pages_compare')`)).rows.map((r) => [r.key, r.value]));
  const cmp = settings.private_pages_compare as { urls?: string[] } | undefined;
  if (cmp?.urls?.length) return compareRun(ctx, cmp.urls);
  const perRun = Math.max(0, Math.min(500, Number((settings.private_pages as { perRun?: number } | undefined)?.perRun ?? PAGES_PER_RUN)));
  const share = Number((settings.private_pages as { countryShare?: number } | undefined)?.countryShare ?? 0.4);
  const pages = await duePurchasePages(ctx.db, perRun, share);
  const started = Date.now();
  let read = 0, unchanged = 0, failed = 0, aiRead = 0, needs = 0, dropped = 0, cost = 0, budgetStop = false;
  for (const p of pages) {
    if (Date.now() - started > TIME_BOX_MS) break;
    read++;
    const f = await fetchPage(p.url);
    if (!f.ok) { failed++; await savePageReading(ctx.db, p, { status: f.status, state: f.state }); continue; }
    if (p.last_hash && p.last_hash === f.hash) { unchanged++; await savePageReading(ctx.db, p, { status: 'unchanged', hash: f.hash }); continue; }
    try {
      const r = await readNeeds(ctx, p, f.text, PAGE_MODEL);
      aiRead++; cost += r.costUsd; dropped += r.dropped;
      needs += await savePageReading(ctx.db, p, { status: r.needs.length ? `${r.needs.length} needs` : 'no need named', hash: f.hash, needs: r.needs });
    } catch (e) {
      if (e instanceof LlmBudgetError) { budgetStop = true; await ctx.log('warn', 'daily AI budget reached; the rest waits for the next run', { error: e.message }); break; }
      failed++; await savePageReading(ctx.db, p, { status: `read failed: ${(e as Error).message}`.slice(0, 200) });
    }
  }
  const match = needs ? await rematchNeeds(ctx.db).catch(() => null) : null;
  return { due: pages.length, read, unchanged, failed, aiRead, needsAdded: needs, droppedNotOnPage: dropped, costUsd: Number(cost.toFixed(4)), budgetStop, ...(match ? { match } : {}) };
}
