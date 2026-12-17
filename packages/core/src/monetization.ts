/**
 * BuySense monetization (owner plan, 17 Dec 2026). Customer acquisition first: everything useful is free; money comes from
 * successful transactions under an agreed arrangement, optional premium plans, affiliate commissions and API usage tiers.
 *
 * Hard rules from the owner, enforced here and in billing code:
 * - No plan is charged until the founder approves it going live (status 'planned' until then; system_settings.pricing_live).
 * - At most ONE transaction fee per transaction: never Business + RFQ commission together (and a savings fee replaces both).
 * - Commissions only where an agreement exists and only inside the agreed ranges; no hidden charges.
 * - API beta allowances stay until a change is announced.
 * Deterministic code only: no AI decides a price, a fee or a charge.
 */
export type PlanDivision = 'business' | 'ai' | 'rfq' | 'api';
export type PlanStatus = 'free' | 'planned' | 'live';
export interface Plan {
  id: string; division: PlanDivision; name: string; priceUsd: number; interval: 'month' | null; audience: string;
  includes: string[]; /** API plans: standard calls per month. */ monthlyCalls?: number; custom?: boolean;
}

export const PLANS: Plan[] = [
  // BuySense Business
  { id: 'business-free', division: 'business', name: 'Business Free', priceUsd: 0, interval: null, audience: 'Buyers and suppliers',
    includes: ['Buyer and supplier registration', 'Product listings and supplier search', 'Bulk purchase requests', 'Basic AI quotation analysis'] },
  { id: 'business-tools', division: 'business', name: 'Advanced procurement tools', priceUsd: 9.99, interval: 'month', audience: 'Purchasing teams',
    includes: ['Saved and recurring purchase lists (prepared for your approval)', 'Multi-supplier cart planning', 'Spend history and exports'] },
  // BuySense AI
  { id: 'ai-free', division: 'ai', name: 'AI Free', priceUsd: 0, interval: null, audience: 'Everyone, permanently',
    includes: ['AI shopping assistant', 'Find it for me requests', 'Budget planner', 'Cheaper alternatives'] },
  { id: 'ai-pro', division: 'ai', name: 'Personal Pro', priceUsd: 2.99, interval: 'month', audience: 'Regular shoppers',
    includes: ['Higher daily AI limits', 'More active Find it for me requests', 'Price-drop alerts on saved items'] },
  { id: 'ai-premium', division: 'ai', name: 'Personal Premium', priceUsd: 5.99, interval: 'month', audience: 'Heavy shoppers',
    includes: ['Everything in Pro', 'Personal purchasing agent that learns your preferences (opt-in)', 'Priority processing'] },
  { id: 'ai-business', division: 'ai', name: 'Business AI', priceUsd: 9.99, interval: 'month', audience: 'Small businesses',
    includes: ['Business purchasing assistant', 'Team budgets and approval-ready lists', 'Higher AI limits'] },
  // BuySense RFQ
  { id: 'rfq-free', division: 'rfq', name: 'RFQ Free', priceUsd: 0, interval: null, audience: 'Buyers and suppliers',
    includes: ['Post RFQs (buyers)', 'Supplier registration and quoting', 'Basic AI quotation analysis'] },
  { id: 'rfq-supplier-pro', division: 'rfq', name: 'Advanced supplier dashboard', priceUsd: 4.99, interval: 'month', audience: 'Suppliers',
    includes: ['Demand insights by category and country', 'Quote win/loss history', 'Catalogue performance'] },
  { id: 'rfq-analysis-pro', division: 'rfq', name: 'Advanced quotation analysis', priceUsd: 2.99, interval: 'month', audience: 'Buyers',
    includes: ['More quotes per comparison', 'Saved comparisons and history', 'Landed-cost inputs (duties, freight)'] },
  // BuySense API and MCP (standard calls per month after the beta)
  { id: 'api-free', division: 'api', name: 'Developer Free', priceUsd: 0, interval: null, audience: 'Developers', monthlyCalls: 1000, includes: ['1,000 standard calls a month', 'REST API and MCP server'] },
  { id: 'api-starter', division: 'api', name: 'Starter', priceUsd: 4.99, interval: 'month', audience: 'Small apps', monthlyCalls: 10_000, includes: ['10,000 standard calls a month'] },
  { id: 'api-pro', division: 'api', name: 'Professional', priceUsd: 14.99, interval: 'month', audience: 'Growing apps', monthlyCalls: 50_000, includes: ['50,000 standard calls a month'] },
  { id: 'api-business', division: 'api', name: 'Business', priceUsd: 49.99, interval: 'month', audience: 'Platforms', monthlyCalls: 200_000, includes: ['200,000 standard calls a month'] },
  { id: 'api-enterprise', division: 'api', name: 'Enterprise and white-label', priceUsd: 0, interval: null, audience: 'Large integrations', custom: true, includes: ['Custom commercial terms'] },
];

/** Current API beta allowance, kept until a change is announced (owner rule). */
export const API_BETA = { dailyCalls: 1000, perMinute: 60 } as const;

/** Commission ranges from the owner's plan. Only charged where agreed in writing, inside these ranges. */
export const COMMISSION_RANGES = { business: { min: 0.01, max: 0.02 }, rfq: { min: 0.005, max: 0.01 }, savings: { min: 0.05, max: 0.05 } } as const;
export type FeeKind = keyof typeof COMMISSION_RANGES;

export interface FeeAgreement { kind: FeeKind; rate: number; agreementRef: string }
export interface FeeInput {
  amount: number; currency: string; /** where the deal came from */ origin: 'rfq' | 'business' | 'shop';
  agreements: FeeAgreement[]; /** independently verified savings, same currency */ verifiedSavings?: number | null;
}
export interface FeeResult { kind: FeeKind | null; rate: number; fee: number; basis: number; currency: string; reason: string }

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The one fee for a successful transaction. Order: an agreed savings fee (if savings were independently verified) replaces
 * commission; otherwise the commission of the channel the deal came from (RFQ before Business). Never two fees.
 * Rates outside the owner's ranges are refused (throw) rather than silently clamped.
 */
export function transactionFee(t: FeeInput): FeeResult {
  if (!(t.amount > 0)) return { kind: null, rate: 0, fee: 0, basis: 0, currency: t.currency, reason: 'no successful transaction amount' };
  for (const a of t.agreements) {
    const r = COMMISSION_RANGES[a.kind];
    if (!(a.rate >= r.min && a.rate <= r.max)) throw new Error(`${a.kind} rate ${a.rate} is outside the approved range ${r.min}-${r.max}`);
    if (!a.agreementRef?.trim()) throw new Error(`${a.kind} fee needs a written agreement reference`);
  }
  const find = (k: FeeKind) => t.agreements.find((a) => a.kind === k);
  const savings = find('savings');
  if (savings && t.verifiedSavings != null && t.verifiedSavings > 0)
    return { kind: 'savings', rate: savings.rate, basis: round2(t.verifiedSavings), fee: round2(t.verifiedSavings * savings.rate), currency: t.currency, reason: `savings fee under ${savings.agreementRef}; no commission on this transaction` };
  const channel = t.origin === 'rfq' ? (find('rfq') ?? find('business')) : t.origin === 'business' ? find('business') : undefined;
  if (!channel) return { kind: null, rate: 0, fee: 0, basis: round2(t.amount), currency: t.currency, reason: savings ? 'savings agreement but no independently verified savings: no fee' : 'no agreement covers this transaction: no fee' };
  return { kind: channel.kind, rate: channel.rate, basis: round2(t.amount), fee: round2(t.amount * channel.rate), currency: t.currency, reason: `${channel.kind} commission under ${channel.agreementRef}; one fee only` };
}

/** Plan status: free plans are live; paid plans stay 'planned' until the founder approves them (ids in pricing_live). */
export function planStatus(p: Plan, approvedLive: readonly string[] = []): PlanStatus {
  if (p.priceUsd === 0 && !p.custom) return 'free';
  return approvedLive.includes(p.id) ? 'live' : 'planned';
}

/** Owner rule: review pricing every 30 days. */
export function pricingReviewDue(lastReviewIso: string | null, now: Date): boolean {
  if (!lastReviewIso) return true;
  return now.getTime() - new Date(lastReviewIso).getTime() >= 30 * 86_400_000;
}
