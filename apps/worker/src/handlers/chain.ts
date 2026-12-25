/**
 * The agents as one chain (owner 23 Dec 2026: "if all agents do not work collectively we would get nothing after a year";
 * "whatever they find, whatever is required, they have to share with the team"):
 *   demand -> buyer -> supplier -> outreach and follow-up -> quote -> order.
 * chainGaps() counts the places where one link has handed work to the next and nothing has happened yet. A01 (CEO) runs it
 * daily and A60 puts the lines in the owner's email, so a stalled reply or request is seen the next morning, not after a week.
 * Plain SQL on the tables the links already write; nothing is estimated and nothing is sent to anyone.
 */
import type { AgentContext } from '../context.js';
import { demandTopics } from './demand-topics.js';

export type ChainGaps = {
  repliesWaiting24h: number; requestsWithoutFirstAnswer: number; requestsWithoutQuote72h: number; ownQuotesWaitingOwner: number;
  replyProductsWithoutSupplier: number; paidOrdersNotForwarded: number; demandTopics: string[];
};

export async function chainGaps(db: AgentContext['db']): Promise<ChainGaps> {
  const r = (await db.query(`SELECT
      -- A buyer or supplier replied (genuine replies only: A18 does not log auto-replies) and no email from us to that address since.
      (SELECT count(DISTINCT lower(l.to_email)) FROM outreach_log l WHERE l.direction='in' AND l.created_at > now() - interval '14 days' AND l.created_at < now() - interval '24 hours'
          AND NOT EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email = lower(l.to_email))
          AND NOT EXISTS (SELECT 1 FROM owner_outbox o WHERE lower(o.to_email) = lower(l.to_email) AND o.status='sent' AND o.sent_at > l.created_at)
          AND NOT EXISTS (SELECT 1 FROM outreach_log m WHERE m.direction='out' AND m.status='sent' AND lower(m.to_email) = lower(l.to_email) AND m.created_at > l.created_at))::int replies_waiting,
      (SELECT count(*) FROM shopping_requests s WHERE s.kind='business' AND s.confirmed_at IS NOT NULL AND s.confirmed_at < now() - interval '30 minutes'
          AND s.confirmed_at > now() - interval '14 days' AND NOT EXISTS (SELECT 1 FROM rfq_first_answers f WHERE f.request_id=s.id))::int no_first_answer,
      (SELECT count(*) FROM shopping_requests s WHERE s.kind='business' AND s.active AND s.confirmed_at IS NOT NULL AND s.confirmed_at < now() - interval '72 hours'
          AND s.confirmed_at > now() - interval '30 days' AND NOT EXISTS (SELECT 1 FROM rfq_quotes q WHERE q.request_id=s.id AND q.status <> 'withdrawn')
          AND NOT EXISTS (SELECT 1 FROM business_quotes b WHERE b.request_id=s.id AND b.status IN ('sent','accepted')))::int no_quote,
      (SELECT count(*) FROM business_quotes WHERE status='draft' AND valid_until > now())::int quotes_waiting,
      (SELECT count(*) FROM reply_supplier_searches WHERE status='searched' AND product IS NOT NULL AND coalesce(jsonb_array_length(suppliers), 0) = 0
          AND searched_at > now() - interval '14 days')::int reply_no_supplier,
      (SELECT count(*) FROM orders WHERE status='paid' AND NOT is_synthetic AND paid_at < now() - interval '2 hours'
          AND NOT EXISTS (SELECT 1 FROM supplier_orders so WHERE so.order_id = orders.id))::int unforwarded`)).rows[0];
  return { repliesWaiting24h: r.replies_waiting, requestsWithoutFirstAnswer: r.no_first_answer, requestsWithoutQuote72h: r.no_quote, ownQuotesWaitingOwner: r.quotes_waiting,
    replyProductsWithoutSupplier: r.reply_no_supplier, paidOrdersNotForwarded: r.unforwarded, demandTopics: await demandTopics(db, 10, 'business') };
}

/** Lines for the owner's daily email: every open gap with who acts on it, then the demand the agents are working from. */
export function chainLines(g: ChainGaps): string[] {
  const gaps = [
    [g.repliesWaiting24h, 'replies from buyers or suppliers waiting over 24 h for our answer (draft answers are in your reply alerts)'],
    [g.requestsWithoutFirstAnswer, 'confirmed quote requests without the 20-minute first answer (A40)'],
    [g.requestsWithoutQuote72h, 'quote requests with no supplier quote after 72 h (supplier alerts and the deal desk)'],
    [g.ownQuotesWaitingOwner, 'BuySense quotes drafted and waiting for your approval (Admin → Procurement)'],
    [g.replyProductsWithoutSupplier, 'buyer replies naming a product with no supplier found yet'],
    [g.paidOrdersNotForwarded, 'paid orders not passed to the supplier after 2 h'],
  ].filter(([n]) => Number(n) > 0).map(([n, what]) => `  ${n} ${what}.`);
  return [
    'TEAM CHAIN (demand → buyer → supplier → outreach → quote → order; A01 checks every link daily):',
    ...(gaps.length ? gaps : ['  No link is waiting: every reply, request and quote has been passed on.']),
    `  Demand the agents search from now (A20 suppliers, A37 buyers): ${g.demandTopics.join(', ') || 'none recorded yet; they explore all trades'}.`,
  ];
}

/** Totals for A01's own priority list. */
export const chainOpen = (g: ChainGaps) => g.repliesWaiting24h + g.requestsWithoutFirstAnswer + g.requestsWithoutQuote72h + g.ownQuotesWaitingOwner + g.replyProductsWithoutSupplier + g.paidOrdersNotForwarded;
