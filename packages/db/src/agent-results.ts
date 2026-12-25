import type { Pool, PoolClient } from 'pg';
type Q = Pool | PoolClient;

/**
 * Evening agent report (owner, 24 Dec 2026: "they have to tell you every evening what they were doing, what was the result").
 * One line per site agent for the last 24 hours: runs, failures, and the sum of every numeric figure its runs recorded in their
 * summaries (emails sent, products added, leads found and so on). Only numbers and key names are read from the summaries, and
 * errors are cut short with email addresses and link parameters removed, so the report carries no customer data or secrets.
 * "No result" = no run, or every recorded figure was 0. Those agents come first.
 */
export interface AgentResultLine {
  code: string; name: string; status: 'off' | 'waiting' | 'no_run' | 'failing' | 'no_result' | 'result';
  reason: string | null; runs24: number; fails24: number; lastFinished: string | null; lastError: string | null;
  results: Record<string, number>; backlog: Record<string, number>;
}

/** Figures that describe how a run went, not what it achieved. */
const NOT_RESULTS = /^(ms|duration|durationms|elapsed|attempts?|limit|cap|max|min|batch|batchsize|page|pages|offset|version|hours|days|minutes|threshold|factor|rate|ratio|score|avg|average|cost|costusd|spendusd|tokens?|inputtokens|outputtokens)$/i;
/** Figures that say work is waiting (a run stopped at its cap, or left items for later). */
const BACKLOG = /(remaining|backlog|queued|pending|left|deferred|overflow|capped|skippedlimit|waiting|due)$/i;

const scrub = (s: string | null) => s == null ? null
  : s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]').replace(/([?&][\w-]+)=[^&\s]+/g, '$1=…').replace(/(key|token|secret|password)\S*/gi, '$1…').slice(0, 140);

export async function agentEveningReport(db: Q): Promise<{ at: string; agents: AgentResultLine[]; totals: Record<string, number> }> {
  const defs = (await db.query(`SELECT d.code, d.name, d.state, d.paused, d.enabled, d.unmet_requirements,
      (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.started_at > now() - interval '24 hours') runs24,
      (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' AND r.started_at > now() - interval '24 hours') fails24,
      (SELECT max(r.finished_at) FROM agent_runs r WHERE r.agent_code=d.code AND r.status='succeeded') last_finished,
      (SELECT r.error FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' AND r.started_at > now() - interval '24 hours' ORDER BY r.started_at DESC LIMIT 1) last_error
    FROM agent_definitions d ORDER BY d.code`)).rows;
  const nums = (await db.query(`SELECT r.agent_code code, e.key, sum((e.value)::text::numeric)::float total
      FROM agent_runs r CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(r.summary)='object' THEN r.summary ELSE '{}'::jsonb END) e
      WHERE r.started_at > now() - interval '24 hours' AND r.status='succeeded' AND jsonb_typeof(e.value)='number' GROUP BY 1, 2`)).rows as { code: string; key: string; total: number }[];
  const latest = (await db.query(`SELECT DISTINCT ON (r.agent_code) r.agent_code code, r.summary FROM agent_runs r
      WHERE r.started_at > now() - interval '24 hours' AND r.status='succeeded' ORDER BY r.agent_code, r.started_at DESC`)).rows as { code: string; summary: unknown }[];
  const by = new Map<string, Record<string, number>>();
  for (const x of nums) if (!NOT_RESULTS.test(x.key.replace(/[_-]/g, '')) && !BACKLOG.test(x.key.replace(/[_-]/g, ''))) (by.get(x.code) ?? by.set(x.code, {}).get(x.code)!)[x.key] = Math.round(x.total * 100) / 100;
  const back = new Map<string, Record<string, number>>();
  for (const l of latest) {
    const s = l.summary && typeof l.summary === 'object' && !Array.isArray(l.summary) ? l.summary as Record<string, unknown> : {};
    const b: Record<string, number> = {};
    for (const [k, v] of Object.entries(s)) if (typeof v === 'number' && v > 0 && BACKLOG.test(k.replace(/[_-]/g, ''))) b[k] = v;
    if (Object.keys(b).length) back.set(l.code, b);
  }
  const totals: Record<string, number> = {};
  const agents: AgentResultLine[] = defs.map((d) => {
    const results = by.get(d.code) ?? {};
    const hasResult = Object.values(results).some((v) => v !== 0);
    const status: AgentResultLine['status'] = !d.enabled || d.paused || d.state === 'disabled' ? 'off' : d.state === 'waiting_dependency' ? 'waiting'
      : d.runs24 === 0 ? 'no_run' : d.fails24 > 0 && d.fails24 === d.runs24 ? 'failing' : hasResult ? 'result' : 'no_result';
    const reason = status === 'off' ? (d.paused ? 'paused (needs owner OK)' : (d.unmet_requirements ?? []).includes('handler not implemented yet') ? 'not built' : 'switched off')
      : status === 'waiting' ? `waiting on ${(d.unmet_requirements ?? []).join(', ') || 'a requirement'}` : null;
    totals[status] = (totals[status] ?? 0) + 1;
    return { code: d.code, name: d.name, status, reason, runs24: d.runs24, fails24: d.fails24, lastFinished: d.last_finished ? new Date(d.last_finished).toISOString() : null,
      lastError: scrub(d.last_error), results, backlog: back.get(d.code) ?? {} };
  });
  const order = { failing: 0, no_run: 1, no_result: 2, waiting: 3, off: 4, result: 5 } as const;
  agents.sort((a, b) => order[a.status] - order[b.status] || a.code.localeCompare(b.code));
  return { at: new Date().toISOString(), agents, totals };
}

/** Plain-text lines for the daily email: agents with no result first, each with its figures or its reason. */
export function agentEveningLines(r: Awaited<ReturnType<typeof agentEveningReport>>): string[] {
  const label = { failing: 'ALL RUNS FAILED', no_run: 'DID NOT RUN', no_result: 'RAN, NO RESULT', waiting: 'WAITING', off: 'OFF', result: 'RESULT' } as const;
  const fig = (o: Record<string, number>) => Object.entries(o).filter(([, v]) => v !== 0).map(([k, v]) => `${k} ${v}`).join(', ');
  return [
    `AGENT RESULTS, last 24 h (${Object.entries(r.totals).map(([k, v]) => `${label[k as keyof typeof label]} ${v}`).join(' · ')}):`,
    ...r.agents.map((a) => `  ${a.code} ${a.name}: ${label[a.status]}. ${a.runs24} runs${a.fails24 ? `, ${a.fails24} failed` : ''}.`
      + `${fig(a.results) ? ` Result: ${fig(a.results)}.` : ''}${a.reason ? ` ${a.reason}.` : ''}${a.lastError ? ` Last error: ${a.lastError}` : ''}`
      + `${fig(a.backlog) ? ` Work waiting: ${fig(a.backlog)}.` : ''}`),
  ];
}

/** Visits from tagged links by campaign and source (24 Dec 2026, owner's 75 campaigns). Cookie-free daily counts. */
export async function campaignVisits(db: Q, days: number) {
  const d = Math.min(Math.max(Math.floor(days) || 7, 1), 90);
  const rows = (await db.query(`SELECT campaign, source, sum(views)::int views, min(day)::text first_day, max(day)::text last_day
      FROM page_views_campaign_daily WHERE day > current_date - $1::int GROUP BY 1, 2 ORDER BY 1, 3 DESC`, [d])).rows as { campaign: string; source: string; views: number; first_day: string; last_day: string }[];
  return { days: d, rows, note: 'Visits that arrived on a link with a utm_campaign tag, by campaign and source; known bots removed. Counting started 24 Dec 2026 (after PR 159 went live).' };
}

/** One line for the daily email: yesterday's tagged visits per campaign. */
export async function campaignVisitLine(db: Q, day: string): Promise<string> {
  const rows = (await db.query(`SELECT campaign, string_agg(source || ' ' || v, ', ' ORDER BY v DESC) s, sum(v)::int t FROM
      (SELECT campaign, source, sum(views)::int v FROM page_views_campaign_daily WHERE day=$1::date GROUP BY 1, 2) x GROUP BY 1 ORDER BY 3 DESC`, [day])).rows;
  return `CAMPAIGN VISITS ${day} (tagged links only): ${rows.map((r) => `${r.campaign} ${r.t} (${r.s})`).join('; ') || 'none recorded'}.`;
}
