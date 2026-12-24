/**
 * The owner's 75 permanent marketing campaigns (24 Dec 2026). The register lives in marketing_campaigns; every result here is
 * counted from the tables the site already writes, by link tag (utm_campaign) or email campaign id, never typed in or estimated.
 * A01 runs campaignUpkeep() daily (audit, next dates); A60 puts campaignLines() in the owner's email. No LLM and nothing is sent.
 */
import type { AgentContext } from '../context.js';

type Db = AgentContext['db'];
export const CAMPAIGN_COUNT = 75;
/** An ACTIVE campaign must show real work within this many days. */
export const EVIDENCE_DAYS = 14;

export type CampaignRow = {
  id: number; name: string; utm_tag: string; status: string; promoted: boolean; agent_code: string; dependency: string | null; implementation_gap: string | null;
  next_action: string; next_run_at: Date | null; cadence_days: number; last_reviewed_at: Date | null; lessons: string | null;
  last_run: Date | null; run_24h: boolean; emails: number; posts: number; replies: number; rfqs: number; quotes: number; orders: number; gmv: Record<string, number>;
  contribution: Record<string, number>; suppliers: number; partners: number; cost_usd: number;
};

/** Every campaign with its evidence and results since it was registered or tagged. Unconfirmed requests and our own tests are not enquiries. */
export async function campaignRows(db: Db, now: Date): Promise<CampaignRow[]> {
  return (await db.query(`WITH c AS (SELECT m.*, m.aliases || m.utm_tag AS tags FROM marketing_campaigns m),
    work AS (
      SELECT c.id, r.ran_at AS at, 'run' AS kind, r.cost_usd FROM c JOIN marketing_campaign_runs r ON r.campaign_id=c.id AND NOT r.is_synthetic
      UNION ALL SELECT c.id, l.sent_at, 'email', 0 FROM c JOIN outreach_log l ON l.campaign = ANY(c.tags) AND l.direction='out' AND l.status='sent'
      UNION ALL SELECT c.id, s.published_at, 'post', 0 FROM c JOIN social_posts s ON s.content->>'campaign' = ANY(c.tags) AND s.status='published')
    , w AS (SELECT id, max(at) FILTER (WHERE at <= $1) last_run, coalesce(bool_or(at > $1::timestamptz - interval '24 hours' AND at <= $1), false) run_24h,
        count(*) FILTER (WHERE kind='email')::int emails, count(*) FILTER (WHERE kind='post')::int posts, coalesce(sum(cost_usd),0)::float cost_usd FROM work GROUP BY id)
    , req AS (SELECT c.id, s.id AS request_id FROM c JOIN shopping_requests s ON s.utm_campaign = ANY(c.tags) AND s.kind='business' AND s.confirmed_at IS NOT NULL
        AND lower(s.email) NOT LIKE '%@buysense.online')
    , money AS (SELECT req.id, q.currency_code, sum(q.unit_price*q.quantity)::float gmv, sum(coalesce(q.commission_amount,0)) FILTER (WHERE q.buyer_paid_at IS NOT NULL)::float contribution
        FROM req JOIN rfq_quotes q ON q.request_id=req.request_id AND q.order_confirmed_at IS NOT NULL AND q.cancelled_at IS NULL AND NOT q.is_synthetic GROUP BY 1,2)
    SELECT c.id, c.name, c.utm_tag, c.status, c.promoted, c.agent_code, c.dependency, c.implementation_gap, c.next_action, c.next_run_at, c.cadence_days, c.last_reviewed_at, c.lessons,
      w.last_run, coalesce(w.run_24h,false) run_24h, coalesce(w.emails,0) emails, coalesce(w.posts,0) posts, coalesce(w.cost_usd,0) cost_usd,
      (SELECT count(DISTINCT i.id)::int FROM outreach_log i WHERE i.direction='in' AND EXISTS (SELECT 1 FROM outreach_log o WHERE o.direction='out' AND o.status='sent'
        AND o.campaign = ANY(c.tags) AND lower(o.to_email)=lower(i.to_email) AND o.sent_at < i.created_at)) replies,
      (SELECT count(*)::int FROM req WHERE req.id=c.id) rfqs,
      (SELECT count(*)::int FROM req JOIN rfq_quotes q ON q.request_id=req.request_id AND q.status<>'withdrawn' AND NOT q.is_synthetic WHERE req.id=c.id) quotes,
      (SELECT count(*)::int FROM req JOIN rfq_quotes q ON q.request_id=req.request_id AND q.order_confirmed_at IS NOT NULL AND q.cancelled_at IS NULL AND NOT q.is_synthetic WHERE req.id=c.id) orders,
      coalesce((SELECT jsonb_object_agg(currency_code, gmv) FROM money WHERE money.id=c.id), '{}') gmv,
      coalesce((SELECT jsonb_object_agg(currency_code, coalesce(contribution,0)) FROM money WHERE money.id=c.id), '{}') contribution,
      (SELECT count(*)::int FROM supplier_accounts a WHERE a.utm_campaign = ANY(c.tags)) suppliers,
      (SELECT count(*)::int FROM consultant_accounts a WHERE a.utm_campaign = ANY(c.tags)) partners
    FROM c LEFT JOIN w ON w.id=c.id ORDER BY c.id`, [now])).rows;
}

export type CampaignAudit = { registered: number; missing: number[]; withoutAgent: number[]; activeWithoutEvidence: number[]; overdue: number[]; notReviewed30d: number };

/** The owner's daily checks: all 75 present, each with a working agent, each active one with recent evidence, none forgotten. */
export async function campaignAudit(db: Db, now: Date, rows?: CampaignRow[]): Promise<CampaignAudit> {
  const all = rows ?? await campaignRows(db, now);
  const have = new Set(all.map((c) => c.id));
  const on = new Set((await db.query(`SELECT code FROM agent_definitions WHERE enabled AND NOT paused`)).rows.map((r: { code: string }) => r.code));
  const since = now.getTime() - EVIDENCE_DAYS * 86_400_000;
  return {
    registered: all.length,
    missing: Array.from({ length: CAMPAIGN_COUNT }, (_, i) => i + 1).filter((i) => !have.has(i)),
    withoutAgent: all.filter((c) => !on.has(c.agent_code)).map((c) => c.id),
    activeWithoutEvidence: all.filter((c) => c.status === 'ACTIVE' && (!c.last_run || c.last_run.getTime() < since)).map((c) => c.id),
    // No next date at all, or a date more than a day past with nothing recorded since.
    overdue: all.filter((c) => !['PAUSED', 'VERIFIED_COMPLETE'].includes(c.status) && (!c.next_run_at || c.next_run_at.getTime() < now.getTime() - 86_400_000)).map((c) => c.id),
    notReviewed30d: all.filter((c) => !c.last_reviewed_at || c.last_reviewed_at.getTime() < now.getTime() - 30 * 86_400_000).length,
  };
}

/** After real work: READY becomes ACTIVE and the next date moves on. Paused, waiting and unproven campaigns are left as they are. */
export async function campaignUpkeep(db: Db, now: Date): Promise<CampaignAudit> {
  for (const c of await campaignRows(db, now)) {
    if (!['READY', 'ACTIVE'].includes(c.status) || !c.last_run) continue;
    if (c.status === 'READY' && c.last_run.getTime() > now.getTime() - EVIDENCE_DAYS * 86_400_000)
      await db.query(`UPDATE marketing_campaigns SET status='ACTIVE', updated_at=now() WHERE id=$1`, [c.id]);
    if (c.next_run_at && c.next_run_at <= now && c.last_run.getTime() >= c.next_run_at.getTime() - 12 * 3_600_000)
      await db.query(`UPDATE marketing_campaigns SET next_run_at=$2, updated_at=now() WHERE id=$1`, [c.id, new Date(c.last_run.getTime() + c.cadence_days * 86_400_000)]);
  }
  return campaignAudit(db, now);
}

const label = (c: CampaignRow) => `${String(c.id).padStart(2, '0')} ${c.name}`;
const money = (m: Record<string, number>) => Object.entries(m).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ') || '0';
const ids = (a: number[]) => a.map((i) => String(i).padStart(2, '0')).join(', ');

/** Section 15 of the mandate, short enough for the daily email. Best and weakest are named only when results exist to rank. */
export function campaignLines(rows: CampaignRow[], audit: CampaignAudit, now: Date): string[] {
  const n = (f: (c: CampaignRow) => boolean) => rows.filter(f).length;
  const sum = (k: 'emails' | 'posts' | 'replies' | 'rfqs' | 'quotes' | 'orders' | 'suppliers' | 'partners' | 'cost_usd') => rows.reduce((t, c) => t + Number(c[k]), 0);
  const total = (k: 'gmv' | 'contribution') => { const m: Record<string, number> = {}; for (const c of rows) for (const [cur, v] of Object.entries(c[k])) m[cur] = (m[cur] ?? 0) + v; return money(m); };
  const score = (c: CampaignRow) => [c.orders, c.quotes, c.rfqs, c.suppliers + c.partners, c.replies];
  const better = (a: CampaignRow, b: CampaignRow) => { const x = score(a), y = score(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i]! - x[i]!; return a.id - b.id; };
  const tried = rows.filter((c) => c.last_run);
  const best = tried.filter((c) => score(c).some((v) => v > 0)).sort(better).slice(0, 5);
  const weak = tried.filter((c) => score(c).every((v) => v === 0) && c.emails + c.posts > 0).sort((a, b) => b.emails + b.posts - a.emails - a.posts).slice(0, 5);
  const month = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 7);
  const today = rows.filter((c) => c.run_24h);
  const problems = [
    ...(audit.missing.length ? [`missing from the register: ${ids(audit.missing)}`] : []),
    ...(audit.withoutAgent.length ? [`agent off or paused: ${ids(audit.withoutAgent)}`] : []),
    ...(audit.activeWithoutEvidence.length ? [`active but no work recorded in ${EVIDENCE_DAYS} days: ${ids(audit.activeWithoutEvidence)}`] : []),
    ...(audit.overdue.length ? [`past their date with nothing recorded: ${ids(audit.overdue)}`] : []),
  ];
  return [
    'GLOBAL CAMPAIGN PERFORMANCE (your 75 campaigns; counted from link tags and email logs only):',
    `  Registered ${rows.length} of ${CAMPAIGN_COUNT}. Active ${n((c) => c.status === 'ACTIVE')}, worked on in the last 24 h ${today.length}, waiting on something ${n((c) => c.status === 'AWAITING_DEPENDENCY')}, needing something built ${n((c) => !!c.implementation_gap)}, reviewed this month ${n((c) => !!c.last_reviewed_at && new Date(c.last_reviewed_at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 7) === month)}.`,
    `  Last 24 h: ${today.map(label).join('; ') || 'no campaign work recorded'}.`,
    `  Promoted now: ${rows.filter((c) => c.promoted).map(label).join('; ') || 'none'}.`,
    `  Results so far: ${sum('emails')} site-sent campaign emails and ${sum('posts')} Facebook/Instagram posts; ${sum('replies')} replies, ${sum('rfqs')} confirmed enquiries, ${sum('quotes')} quotes, ${sum('orders')} orders, GMV ${total('gmv')} (GMV is not revenue), fees received ${total('contribution')}; ${sum('suppliers')} suppliers and ${sum('partners')} partners signed up. Spend $${sum('cost_usd').toFixed(2)}.`,
    `  Best: ${best.map((c) => `${label(c)} (${c.orders} orders, ${c.quotes} quotes, ${c.rfqs} enquiries, ${c.suppliers + c.partners} sign-ups, ${c.replies} replies)`).join('; ') || 'none yet, no campaign has a result to rank'}.`,
    `  Weakest (work done, no result): ${weak.map((c) => `${label(c)} (${c.emails} emails, ${c.posts} posts)`).join('; ') || 'none'}.`,
    `  Daily check: ${problems.join('; ') || 'all registered, each has a working agent, every active one has recent work'}.`,
  ];
}

export async function campaignReport(db: Db, now: Date): Promise<string[]> {
  const rows = await campaignRows(db, now);
  return campaignLines(rows, await campaignAudit(db, now, rows), now);
}
