/**
 * A17 Affiliate Registration (owner decision 15 Dec 2026: "yes .. if you can handle more revenue by doing this").
 * Automatic applications ONLY where the network offers an official API for it:
 *  - Admitad: POST /advcampaigns/{c_id}/attach/{w_id}/ (scope manage_advcampaigns). Max 5 a day
 *    (AUTO_APPLY_DAILY_MAX), US or worldwide programmes only, and never a programme whose rules
 *    forbid social-network traffic (we post on Facebook, Instagram and Pinterest) or whose rules we can't read.
 *  - Awin, CJ, impact.com and Amazon have no join API: A16 lists their programmes for the owner to join by hand.
 * Kill switch: AUTOMATIC_APPLICATIONS_ENABLED=false.
 */
import { admitadConfig, admitadToken, admitadWebsite } from '@gacp/db';
import type { AgentHandler } from '../context.js';
import { affiliateMarketOfTheDay } from './signals.js';

interface Campaign { id: number; name: string; connected?: boolean; connection_status?: string | null; status?: string; regions?: { region: string }[]; traffics?: { name: string; enabled: boolean }[] }

/** Why a programme must not be auto-joined, or null when it may be. */
export function autoJoinBlocker(p: Campaign, market: string): string | null {
  if (p.connected || ['active', 'pending', 'declined'].includes(p.connection_status ?? '')) return 'already applied';
  if (p.status && p.status !== 'active') return 'programme not active';
  const regions = (p.regions ?? []).map((r) => r.region);
  if (regions.length && !regions.includes(market) && !regions.includes('00')) return `not for ${market}`;
  if (!p.traffics?.length) return 'traffic rules not published';
  const social = p.traffics.filter((t) => /social|smm/i.test(t.name));
  if (!social.length) return 'rules do not mention social traffic';
  if (social.some((t) => !t.enabled)) return 'forbids social-network traffic';
  return null;
}

export const affiliateRegistration: AgentHandler = async (ctx) => {
  if ((ctx.env.AUTOMATIC_APPLICATIONS_ENABLED ?? '').toLowerCase() === 'false') return { skipped: 'AUTOMATIC_APPLICATIONS_ENABLED=false' };
  const ad = admitadConfig(ctx.env);
  if (!ad) return { skipped: 'Admitad not configured', manualNetworks: ['Awin', 'CJ', 'impact.com', 'Amazon'] };
  const market = await affiliateMarketOfTheDay(ctx); // owner 22 Dec: every country in turn, not only the US
  const max = Math.max(0, Math.min(20, Number(ctx.env.AUTO_APPLY_DAILY_MAX ?? 5)));
  const day = ctx.now.toISOString().slice(0, 10);
  const st = await ctx.getState<{ day?: string; today?: number; applied?: { id: number; name: string; at: string }[] }>();
  const usedToday = st.day === day ? st.today ?? 0 : 0;
  const applied = st.applied ?? [];
  if (usedToday >= max) return { market, applied: 0, reason: `daily limit ${max} reached` };

  const readToken = await admitadToken(ad);
  const site = await admitadWebsite(ad, readToken);
  const list: Campaign[] = [];
  for (let offset = 0; offset < 2000; offset += 500) {
    const u = new URL(`${ad.api}/advcampaigns/website/${site.id}/`); u.searchParams.set('limit', '500'); u.searchParams.set('offset', String(offset));
    const res = await fetch(u, { headers: { Authorization: `Bearer ${readToken}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Admitad programmes ${res.status}`);
    const page = ((await res.json()) as { results?: Campaign[] }).results ?? [];
    list.push(...page);
    if (page.length < 500) break;
  }
  const skipped: Record<string, number> = {};
  const done = new Set(applied.map((a) => a.id));
  const eligible = list.filter((p) => {
    if (done.has(p.id)) return false;
    const why = autoJoinBlocker(p, market);
    if (why) { skipped[why] = (skipped[why] ?? 0) + 1; return false; }
    return true;
  });
  const retail = /shop|store|fashion|home|electronic|sport|beauty|garden|toy|pet|market|mall/i;
  eligible.sort((a, b) => Number(retail.test(b.name)) - Number(retail.test(a.name)));
  const picks = eligible.slice(0, max - usedToday);
  if (!picks.length) { await ctx.setState({ ...st, day, today: usedToday }); return { market, applied: 0, eligible: 0, skipped }; }

  // A separate token for the write scope, so a missing scope never breaks the read-only integration.
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: ad.clientId, scope: 'manage_advcampaigns' });
  const tr = await fetch(`${ad.api}/token/`, { method: 'POST', body, signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Basic ${Buffer.from(`${ad.clientId}:${ad.secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' } });
  const tj = (await tr.json().catch(() => ({}))) as { access_token?: string; scope?: string };
  if (!tr.ok || !tj.access_token || !(tj.scope ?? 'manage_advcampaigns').includes('manage_advcampaigns')) {
    await ctx.ownerAction({ kind: 'credentials', service: 'affiliate', urgency: 'normal', title: 'Admitad API app cannot join programmes yet',
      reason: `Automatic Admitad applications need the "manage_advcampaigns" permission on the API app (token answer ${tr.status}). ${eligible.length} suitable programmes are waiting.`,
      recommendedResponse: 'Admitad → Settings → API: allow the "Managing affiliate programs" (manage_advcampaigns) scope for the app, or tell Claude to keep A17 off.',
      dedupeKey: `a17-scope-${day}` });
    return { market, applied: 0, eligible: eligible.length, blocked: 'manage_advcampaigns scope not granted', skipped };
  }
  const results: { id: number; name: string; ok: boolean; note?: string }[] = [];
  for (const p of picks) {
    const res = await fetch(`${ad.api}/advcampaigns/${p.id}/attach/${site.id}/`, { method: 'POST', headers: { Authorization: `Bearer ${tj.access_token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    const text = (await res.text()).replaceAll(tj.access_token, '***').slice(0, 160);
    results.push({ id: p.id, name: p.name, ok: res.ok, note: res.ok ? undefined : `${res.status} ${text}` });
    if (res.ok) applied.push({ id: p.id, name: p.name, at: ctx.now.toISOString() });
  }
  const ok = results.filter((r) => r.ok);
  await ctx.setState({ day, today: usedToday + ok.length, applied: applied.slice(-500), last: results });
  await ctx.log('info', 'admitad applications', { applied: ok.length, failed: results.length - ok.length });
  return { market, network: 'Admitad', applied: ok.length, failed: results.filter((r) => !r.ok), programmes: ok.map((r) => r.name), eligibleLeft: eligible.length - picks.length, skipped,
    note: 'Admitad advertisers approve or decline each application; approved ones are picked up by the Admitad programme sync. Awin, CJ, impact.com and Amazon have no join API (A16 lists them for the owner).' };
};
