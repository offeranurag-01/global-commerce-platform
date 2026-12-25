/**
 * BuySense divisions (owner 17 Dec 2026): Shop, Business, AI, RFQ and API, plus the deterministic parts of the Phase 1 tools
 * (quotation comparison and budget planning). No LLM decides anything here: the AI only reads quotes into numbers; this code
 * does the arithmetic and picks the best offer, so the same input always gives the same answer.
 */

export type DivisionCode = 'shop' | 'business' | 'ai' | 'rfq' | 'api';
/** live = works today; beta = works, still being improved; early_access = sign-up list only, nothing charged; in_development = being built. */
export type FeatureStatus = 'live' | 'beta' | 'early_access' | 'in_development';

export interface DivisionFeature { key: string; name: string; text: string; status: FeatureStatus; href?: string; capability?: number }
export interface Division {
  code: DivisionCode; name: string; short: string; href: string; audience: string; tagline: string;
  /** Plain-language "how we earn money" disclosure shown on the division page. */
  revenue: string; status: FeatureStatus; features: DivisionFeature[];
}

export const DIVISIONS: Division[] = [
  {
    code: 'shop', name: 'BuySense Shop', short: 'Shop', href: '/', audience: 'Shoppers', status: 'live',
    tagline: 'Compare trusted stores worldwide and buy at the best checked price.',
    revenue: 'We earn a commission from partner stores when you buy through our links, and a margin on products we sell ourselves. Rankings never use commission.',
    features: [
      { key: 'compare', name: 'Cross-store price comparison', text: 'Real prices from approved partner stores and suppliers, side by side.', status: 'live', href: '/assistant', capability: 2 },
      { key: 'find', name: 'Find it for me', text: 'Describe anything you want to buy. Our agents keep looking and email real matches under your budget.', status: 'live', href: '/assistant#find-it', capability: 1 },
      { key: 'global', name: 'Global product sourcing', text: 'If we do not list it yet, our product agent looks for it at approved suppliers and adds it.', status: 'beta', href: '/assistant#find-it', capability: 9 },
      { key: 'alternatives', name: 'Cheaper alternatives', text: 'Every product page shows similar products for less, from our catalogue.', status: 'live', capability: 15 },
      { key: 'total-cost', name: 'Total cost comparison', text: 'Shipping, taxes, duties, delivery time and warranty in one number per store.', status: 'in_development', capability: 4 },
    ],
  },
  {
    code: 'business', name: 'BuySense Business', short: 'Business', href: '/business', audience: 'Small businesses, offices and shops', status: 'beta',
    tagline: 'Buy for your business: bulk requests, supplier quotes compared, repeat orders ready for approval.',
    revenue: 'When Business checkout opens, we will charge suppliers a transaction commission. Until then the tools on this page are free.',
    features: [
      { key: 'purchasing-assistant', name: 'Free AI purchasing assistant', text: 'Say what your business needs in your own words. It writes the request, asks for what is missing and sends it to us when you say so.', status: 'beta', href: '/business/assistant', capability: 1 },
      { key: 'bulk-request', name: 'Bulk purchase request', text: 'Tell us what you need, how many and by when. Our agents look for it and suppliers can quote.', status: 'beta', href: '/rfq/new', capability: 1 },
      { key: 'quote-analysis', name: 'AI quotation analysis', text: 'Upload supplier PDFs or paste quotes, see the best commercial offer with the arithmetic shown, and download it as CSV.', status: 'beta', href: '/rfq/analyse', capability: 12 },
      { key: 'budget', name: 'Budget planner', text: 'Give a budget and a shopping list; get the cheapest set of real products that fits.', status: 'beta', href: '/ai/budget', capability: 7 },
      { key: 'recurring', name: 'Recurring procurement', text: 'Saved lists that prepare repeat orders for your approval. Nothing is ever paid automatically.', status: 'early_access', capability: 8 },
      { key: 'multi-cart', name: 'Multi-supplier cart', text: 'One shopping list, split across stores at the lowest total cost.', status: 'early_access', capability: 11 },
      { key: 'group', name: 'Group purchasing', text: 'Combine demand with other small businesses for bulk discounts. Needs supplier partners first.', status: 'early_access', capability: 5 },
      { key: 'savings-fee', name: 'Pay only from savings', text: 'An agreed share of verified savings, instead of fees. Needs a signed agreement first.', status: 'early_access', capability: 10 },
      { key: 'digital-physical', name: 'Software and stock in one place', text: 'Track software subscriptions and physical supplies together, with renewal reminders.', status: 'early_access', capability: 13 },
    ],
  },
  {
    code: 'ai', name: 'BuySense AI', short: 'AI', href: '/ai', audience: 'People who want a personal buyer', status: 'beta',
    tagline: 'Your personal AI purchasing assistant. It finds, compares and plans; you always decide and pay.',
    revenue: 'The free tier stays free. A paid monthly plan (BuySense AI Pro) is planned; nothing is charged today.',
    features: [
      { key: 'assistant', name: 'AI shopping assistant', text: 'Ask in plain words. It searches our partner stores and compares their real prices.', status: 'live', href: '/assistant', capability: 2 },
      { key: 'request', name: 'Price Watch', text: 'Product, maximum price, preferred brand and delivery country: agents check partner stores hourly and email matches for up to 90 days.', status: 'live', href: '/watch', capability: 1 },
      { key: 'budget', name: 'AI budget manager', text: 'Your budget plus your list gives the best set of products that fits.', status: 'beta', href: '/ai/budget', capability: 7 },
      { key: 'alternatives', name: 'Replacement finder', text: 'Compatible, cheaper alternatives to expensive products.', status: 'live', href: '/search', capability: 15 },
      { key: 'personal', name: 'Personal purchasing agent (Pro)', text: 'Learns your preferences and buying history (only if you opt in) to shortlist what suits you.', status: 'early_access', capability: 14 },
    ],
  },
  {
    code: 'rfq', name: 'BuySense RFQ', short: 'RFQ', href: '/rfq', audience: 'Buyers who want competing supplier quotes', status: 'beta',
    tagline: 'Post what you need once. Compare supplier quotations on total cost, delivery and terms.',
    revenue: 'Once the supplier network opens, suppliers will pay a fee or commission on won orders. Buyers pay nothing to post.',
    features: [
      { key: 'post', name: 'Post a request for quotation', text: 'Describe the product, quantity, deadline and budget. Approved suppliers can respond.', status: 'beta', href: '/rfq/new', capability: 1 },
      { key: 'analyse', name: 'AI quotation analysis', text: 'Upload or paste 2 to 5 quotes. AI reads them; plain arithmetic picks the best total offer. Export to CSV or PDF.', status: 'beta', href: '/rfq/analyse', capability: 12 },
      { key: 'scoring', name: 'Supplier reliability scores', text: 'Delivery record, authenticity and complaints from real orders. Shown once a supplier has enough orders to be fair.', status: 'in_development', capability: 6 },
      { key: 'negotiation', name: 'AI-assisted negotiation', text: 'AI asks suppliers for better prices and terms. It never accepts terms or pays: you do.', status: 'early_access', capability: 3 },
      { key: 'suppliers', name: 'Supplier network', text: 'Suppliers apply and are reviewed before they can quote.', status: 'early_access', href: '/sell' },
    ],
  },
  {
    code: 'api', name: 'BuySense API', short: 'API', href: '/developers', audience: 'Apps, marketplaces and AI agents', status: 'beta',
    tagline: 'Purchasing infrastructure for other applications and AI agents: search, price comparison, quote analysis and RFQs, as a REST API and an MCP server.',
    revenue: 'Usage-based API fees later. Free for now: 1,000 calls a day per key.',
    features: [
      { key: 'search', name: 'Product search and price comparison API', text: 'Real offers from approved stores, with prices and when they were checked. Ranked by relevance and price, never by commission.', status: 'beta', href: '/developers/docs' },
      { key: 'quotes', name: 'Quotation analysis API', text: 'Send supplier quotes, get a total-cost comparison.', status: 'beta', capability: 12, href: '/developers/docs' },
      { key: 'mcp', name: 'MCP server for AI agents', text: 'Connect Claude or any MCP client to search products, compare quotes and post RFQs (the user confirms by email).', status: 'beta', href: '/developers/docs' },
      { key: 'keys', name: 'Self-serve API keys', text: 'Create and revoke keys from your BuySense account and see your usage.', status: 'beta', href: '/developers/keys' },
      { key: 'integrations', name: 'SDK, n8n templates and widgets', text: 'JavaScript SDK, OpenAPI file, ready n8n workflows, Claude/ChatGPT MCP setup and free website widgets.', status: 'beta', href: '/developers/integrations' },
      { key: 'agents', name: 'Agent checkout standards', text: 'Support for agent purchasing standards such as the Agentic Commerce Protocol is planned.', status: 'in_development' },
    ],
  },
];

export const DIVISION_CODES = DIVISIONS.map((d) => d.code) as DivisionCode[];
export const divisionByCode = (code: string) => DIVISIONS.find((d) => d.code === code);
export const STATUS_LABEL: Record<FeatureStatus, string> = { live: 'Live', beta: 'Beta', early_access: 'Early access', in_development: 'In development' };

// ── AI quotation analysis (capability 12): deterministic comparison of quotes the AI has read into numbers ──

export interface ParsedQuote {
  supplier: string; currency: string | null; unitPrice: number | null; quantity: number | null;
  shipping: number | null; tax: number | null; otherFees: number | null;
  deliveryDays: number | null; warrantyMonths: number | null; paymentTerms: string | null; validUntil: string | null; notes: string | null;
}
export interface QuoteResult extends ParsedQuote {
  index: number; total: number | null; perUnit: number | null; missing: string[]; meetsDeadline: boolean | null; rank: number | null;
}
export interface QuoteComparison { currency: string | null; quotes: QuoteResult[]; bestIndex: number | null; reasons: string[]; warnings: string[] }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** Normalises whatever the model returned for one quote; anything not a clean number becomes null ("not stated"). */
export function normaliseQuote(raw: Record<string, unknown>, fallbackName: string): ParsedQuote {
  const s = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const cur = s(raw.currency, 3)?.toUpperCase() ?? null;
  return {
    supplier: s(raw.supplier, 120) ?? fallbackName, currency: cur && /^[A-Z]{3}$/.test(cur) ? cur : null,
    unitPrice: num(raw.unitPrice), quantity: num(raw.quantity), shipping: num(raw.shipping), tax: num(raw.tax), otherFees: num(raw.otherFees),
    deliveryDays: num(raw.deliveryDays), warrantyMonths: num(raw.warrantyMonths),
    paymentTerms: s(raw.paymentTerms, 160), validUntil: s(raw.validUntil, 40), notes: s(raw.notes, 300),
  };
}

/**
 * Total cost per quote = unit price × quantity + shipping + tax + other fees. A missing shipping/tax/fee line counts as 0 but is
 * listed under "missing" so the buyer asks the supplier. Only quotes in the main currency with a price are ranked (no FX guesses).
 * Best = lowest total among quotes that meet the deadline (if one was given); ties go to faster delivery, then longer warranty.
 */
export function compareQuotes(quotes: ParsedQuote[], opts: { quantity?: number; neededWithinDays?: number } = {}): QuoteComparison {
  const warnings: string[] = [];
  const counts = new Map<string, number>();
  for (const q of quotes) if (q.currency && q.unitPrice != null) counts.set(q.currency, (counts.get(q.currency) ?? 0) + 1);
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const results: QuoteResult[] = quotes.map((q, index) => {
    const qty = opts.quantity ?? q.quantity ?? null;
    const missing: string[] = [];
    if (q.unitPrice == null) missing.push('price');
    if (qty == null) missing.push('quantity');
    if (q.shipping == null) missing.push('shipping');
    if (q.tax == null) missing.push('tax');
    if (q.deliveryDays == null) missing.push('delivery time');
    if (q.warrantyMonths == null) missing.push('warranty');
    if (!q.currency) missing.push('currency');
    const total = q.unitPrice != null && qty != null ? round2(q.unitPrice * qty + (q.shipping ?? 0) + (q.tax ?? 0) + (q.otherFees ?? 0)) : null;
    const meetsDeadline = opts.neededWithinDays == null || q.deliveryDays == null ? null : q.deliveryDays <= opts.neededWithinDays;
    return { ...q, quantity: qty, index, total, perUnit: total != null && qty ? round2(total / qty) : null, missing, meetsDeadline, rank: null };
  });
  const rankable = results.filter((r) => r.total != null && r.currency === currency);
  for (const r of results) if (r.total != null && r.currency && r.currency !== currency) warnings.push(`${r.supplier} quoted in ${r.currency}, not ${currency}; convert it before comparing (we do not guess exchange rates).`);
  const qtys = new Set(rankable.map((r) => r.quantity));
  if (qtys.size > 1 && opts.quantity == null) warnings.push('The quotes are for different quantities; enter the quantity you need to compare like for like.');
  const order = [...rankable].sort((a, b) => (a.meetsDeadline === false ? 1 : 0) - (b.meetsDeadline === false ? 1 : 0)
    || a.total! - b.total! || (a.deliveryDays ?? 1e9) - (b.deliveryDays ?? 1e9) || (b.warrantyMonths ?? 0) - (a.warrantyMonths ?? 0) || a.index - b.index);
  order.forEach((r, i) => { r.rank = i + 1; });
  const best = order[0] && order[0].meetsDeadline !== false ? order[0] : null;
  const reasons: string[] = [];
  if (best) {
    const next = order[1];
    reasons.push(`${best.supplier} has the lowest total cost: ${best.total!.toFixed(2)} ${currency}.`);
    if (next) reasons.push(`That is ${(next.total! - best.total!).toFixed(2)} ${currency} less than the next quote (${next.supplier}).`);
    if (best.deliveryDays != null) reasons.push(`Delivery in ${best.deliveryDays} days${opts.neededWithinDays != null ? `, within your ${opts.neededWithinDays}-day deadline` : ''}.`);
    if (best.missing.length) reasons.push(`Ask ${best.supplier} to confirm: ${best.missing.join(', ')}.`);
  } else if (rankable.length) {
    reasons.push('No quote meets your delivery deadline. Ask suppliers for faster delivery or change the deadline.');
  } else {
    reasons.push('No quote had a price and quantity we could read. Check the quotes and try again.');
  }
  return { currency, quotes: results, bestIndex: best?.index ?? null, reasons, warnings };
}

// ── AI budget manager (capability 7): cheapest real offer per item, filled in the buyer's priority order ──

export interface BudgetOption { slug: string; title: string; price: number; shipping: number | null; currency: string; store?: string | null }
export interface BudgetPlan {
  currency: string; budget: number; total: number; remaining: number;
  chosen: { need: string; option: BudgetOption; cost: number }[];
  overBudget: { need: string; option: BudgetOption; cost: number }[];
  notFound: string[];
}

/** Items are in the buyer's priority order; an item that would push the total over budget is skipped, later cheaper ones may still fit. */
export function planBudget(budget: number, currency: string, items: { need: string; options: BudgetOption[] }[]): BudgetPlan {
  let total = 0;
  const plan: BudgetPlan = { currency, budget, total: 0, remaining: budget, chosen: [], overBudget: [], notFound: [] };
  for (const it of items) {
    const opts = it.options.filter((o) => o.currency === currency && Number.isFinite(o.price) && o.price >= 0)
      .map((o) => ({ o, cost: round2(o.price + (o.shipping ?? 0)) })).sort((a, b) => a.cost - b.cost);
    const cheapest = opts[0];
    if (!cheapest) { plan.notFound.push(it.need); continue; }
    if (total + cheapest.cost <= budget + 1e-9) { total = round2(total + cheapest.cost); plan.chosen.push({ need: it.need, option: cheapest.o, cost: cheapest.cost }); }
    else plan.overBudget.push({ need: it.need, option: cheapest.o, cost: cheapest.cost });
  }
  plan.total = total; plan.remaining = round2(budget - total);
  return plan;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
