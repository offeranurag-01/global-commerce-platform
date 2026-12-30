import type { AgentContext } from './context.js';
import { crawlCandidates, refillCandidates, WIKIDATA_MIN_QUEUED } from './handlers/company-crawler.js';
import { collectAwards, resolveAwardWinners } from './handlers/contract-awards.js';
import { syncTenderNeeds, rematchNeeds } from '@gacp/db';
import { collectOpenTenders, promoteOpenTenders, sampleWorldBank } from './handlers/open-tenders.js';

/**
 * A37's heavy discovery work: downloads and scans of registry files and company websites (23 Dec 2026). It runs in its
 * own thread with its own memory ceiling (see isolated.ts), so a huge page or file can only end that thread, never the website.
 */
export const HEAVY_TASKS = {
  /** The :20 run's discovery: open tenders, contract awards and winner lookups, company sources, the company crawl. */
  async 'a37-discovery'(ctx: AgentContext) {
    const warn = (what: string, fallback: unknown) => async (e: unknown) => { await ctx.log('warn', `${what} failed`, { error: (e as Error).message }); return fallback; };
    const tenders = await collectOpenTenders(ctx).catch(warn('open tenders', null));
    const tenderLeads = await promoteOpenTenders(ctx).catch(warn('open tender leads', null));
    const worldBank = await sampleWorldBank(ctx).catch(warn('World Bank sample', null));
    // 28 Dec 2026 (owner: "First put all agents at website"): open tenders also become site needs, matched to our own
    // supplier book by rules (no AI, nobody emailed from here). Admin → Needs shows them.
    const needs = await (async () => ({ ...(await syncTenderNeeds(ctx.db)), ...(await rematchNeeds(ctx.db)) }))().catch(warn('site needs', null));
    const awards = await collectAwards(ctx).catch(warn('contract awards', null));
    const winners = await resolveAwardWinners(ctx).catch(warn('award winner lookup', null));
    const refill = (await refillCandidates(ctx).catch(warn('company source refill', { added: 0 }))) as { added: number };
    const crawl = (await crawlCandidates(ctx).catch(warn('company crawl', { crawled: 0, found: 0, buyers: 0, suppliers: 0, partners: 0 }))) as { buyers: number } & Record<string, number>;
    return { tenders, tenderLeads, worldBank, needs, awards, winners, refill, crawl };
  },
  /** The :05, :35 and :50 runs: the company crawl plus two Wikidata country pages. */
  async 'a37-crawl'(ctx: AgentContext) {
    const crawl = await crawlCandidates(ctx).catch(async (e) => { await ctx.log('warn', 'company crawl failed', { error: (e as Error).message }); return null; });
    const sourced = await refillCandidates(ctx, WIKIDATA_MIN_QUEUED, 2).catch(async (e) => { await ctx.log('warn', 'company source refill failed', { error: (e as Error).message }); return null; });
    return { crawl, sourced };
  },
} satisfies Record<string, (ctx: AgentContext) => Promise<Record<string, unknown>>>;

export type HeavyTask = keyof typeof HEAVY_TASKS;
