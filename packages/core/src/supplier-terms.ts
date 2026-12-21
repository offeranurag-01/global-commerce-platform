import { FEE_SCHEDULES, RFQ_FEE_LIMITS, type FeeAgreement, type FeeKind } from './monetization.js';

/**
 * BuySense supplier terms (owner item 8). Version 2026-12-17 approved by the founder on 17 Dec 2026 ("Approve with defaults").
 * Version 2026-12-21 (owner 21 Dec 2026): no percentage in the contract; fees agreed project by project / business to business.
 * It replaced the 2027-01-01 version (fixed rates from 1 Jan 2027, approved 17 Dec), which nobody could accept yet. Suppliers who accepted an earlier version keep it (and its rates) until they accept a newer one.
 * Changing any wording or rate here is a change to a binding agreement: it needs the founder's OK and a NEW version,
 * so that suppliers accept the new text again. Acceptance is stored per supplier with the version it applies to.
 */
export type SupplierFeeKind = Extract<FeeKind, 'rfq' | 'business' | 'india_desk'>;
export interface TermsSection { heading: string; paragraphs?: string[]; bullets?: string[]; table?: { head: string[]; rows: string[][] } }
export interface SupplierTermsDoc { title: string; party: string; sections: TermsSection[] }
export interface SupplierTermsVersion {
  version: string; /** first day new acceptances use it */ effectiveFrom: string; /** fee schedule its rates belong to */ schedule: string;
  /** standard rates for suppliers without a separately agreed rate */ rates: Partial<Record<SupplierFeeKind, number>>; savingsShare: number;
  /** 'per_request': the RFQ commission is the fee BuySense states on each RFQ (no standard RFQ rate). Default 'fixed'. */ rfqFee?: 'fixed' | 'per_request';
  /** 'per_deal' (owner 21 Dec 2026): no percentage in the contract; every fee is agreed in writing project by project or deal by deal. */ feeModel?: 'schedule' | 'per_deal';
  terms: SupplierTermsDoc;
}

/** The first published version (kept as the name existing code and tests use). */
export const SUPPLIER_TERMS_VERSION = '2026-12-17';
/** Default commission rates of the first version. */
export const SUPPLIER_DEFAULT_RATES: Record<'rfq' | 'business', number> = { rfq: 0.01, business: 0.015 };

export const SUPPLIER_TERMS: SupplierTermsDoc = {
  title: 'BuySense supplier terms: commission and dropship',
  party: 'Shashwatek Innovations Pvt Ltd, C-6 Lohia Path, Lucknow, Uttar Pradesh 226010, India, trading as BuySense',
  sections: [
    { heading: 'Who these terms apply to',
      paragraphs: ['These terms apply to suppliers verified on the BuySense supplier portal who send quotes to buyers, supply business buyers under an agreed deal, or sell US-stocked items in the BuySense shop. Registering, uploading a catalogue and seeing requests are free. There is no sign-up fee, listing fee or minimum spend.'],
      table: { head: ['Arrangement', 'What BuySense does', 'What the supplier does'], rows: [
        ['RFQ supplier', 'Shows business requests for quotation; buyers compare quotes by total cost', 'Quotes; ships accepted orders; pays the RFQ commission on completed orders'],
        ['Business supplier', 'Brings business buyers under an agreed deal (a framework or repeat order)', 'Supplies at the agreed prices; pays the Business commission on completed orders'],
        ['Shop dropship supplier (US stock)', "Sells the supplier's US-stocked items in the BuySense shop at its own retail price", 'Ships each order blind to the customer from the US; is paid its listed cost plus US shipping'],
      ] } },
    { heading: 'Commission schedule',
      paragraphs: ['The supplier pays one fee at most per completed transaction, and never both an RFQ and a Business commission on the same order. A commission is due only on an order the buyer has paid for and has not cancelled or refunded.'],
      table: { head: ['Fee', 'Standard rate', 'Allowed range', 'Basis', 'Due when'], rows: [
        ['RFQ commission', '1.0%', '0.5% to 1%', 'Order value excluding tax and shipping', '30 days after delivery, net of returns'],
        ['Business commission', '1.5%', '1% to 2%', 'Order value excluding tax and shipping', '30 days after delivery, net of returns'],
        ['Savings-based fee (paid by the buyer instead of a commission)', '5%', '5%', "Savings verified against the buyer's documented previous price or a competing written quote", 'When the buyer confirms the savings figure'],
      ] },
      bullets: [
        'A different rate inside the allowed range can be agreed with a supplier in writing; volume suppliers can get the lower end.',
        'A Business deal or a savings-based fee also needs a short signed order form naming the buyer, the rate and the start date.',
        "Shop dropship suppliers pay no commission: BuySense earns its margin by buying at the supplier's cost and selling at its own retail price.",
      ] },
    { heading: 'Dropship terms for shop suppliers (US stock)',
      paragraphs: ['The supplier ships each BuySense shop order to the customer from a US warehouse, without its own branding or prices in the parcel.'],
      bullets: [
        "Price hold: the unit cost and US shipping in the supplier's latest catalogue upload apply to every order placed while that upload is current. A price rise applies only to orders placed after a new upload.",
        "Order and dispatch: BuySense sends each order by email with the customer's name, address and SKU. The supplier dispatches within its stated lead time (default 2 business days) and sends tracking the same day.",
        'Stock: the supplier keeps stock figures current. If an ordered item is out of stock, the supplier says so within 1 business day so the customer can be refunded.',
        "Returns: the customer may return an item within 30 days of delivery. The supplier accepts returns of unused items to its US address and refunds its cost to BuySense. Faulty or wrong items are replaced or refunded at the supplier's cost, including return shipping.",
        'Payment to supplier: BuySense pays the cost and shipping for each order by PayPal or bank transfer within 7 days of the tracking showing delivered, or on a schedule agreed in writing.',
        'Customer contact: BuySense handles all customer contact. The supplier never contacts the customer for marketing.',
        'Product compliance: the supplier warrants that items are genuine, legal to sell in the US, and meet US safety and labelling rules for their category.',
      ] },
    { heading: 'Invoicing, payment and disputes',
      paragraphs: ['BuySense invoices commissions monthly, on the 5th, for orders whose 30-day return window closed in the previous month. Payment is due within 15 days by PayPal or bank transfer.'],
      bullets: [
        'Each invoice lists every order, its value, the rate and the fee, so the supplier can check it line by line.',
        'Commission on a later refund is credited on the next invoice.',
        'Disputes are raised in writing within 30 days of the invoice; both sides share their order records and try to settle within 30 days.',
        "BuySense never deducts a fee from a buyer's payment to the supplier without the supplier's written agreement to that method.",
      ] },
    { heading: 'Supplier obligations and quality',
      paragraphs: ['The supplier keeps its portal profile, catalogue, prices and stock accurate, and honours any quote until its stated validity date.'],
      bullets: [
        'No fake reviews, misleading claims, counterfeit, restricted or recalled goods.',
        'No contact with BuySense buyers outside the platform to avoid the commission on a deal that started on BuySense, for 12 months after the request or introduction.',
        'BuySense may record delivery time, defects and complaints from real orders and show a reliability score once a supplier has enough orders for it to be fair. Scores never depend on the commission rate.',
        "BuySense ranks quotes for buyers by total cost and the buyer's stated needs, never by commission.",
      ] },
    { heading: 'Term, termination, data and law',
      paragraphs: ['Either side can end the arrangement with 30 days\u2019 written notice; fees on orders already placed stay due, and open orders are completed.'],
      bullets: [
        'BuySense can suspend a supplier at once for counterfeit goods, safety issues, fraud or repeated failure to ship.',
        'Customer data passed for shipping is used only to fulfil that order and deleted within 90 days of delivery.',
        'These terms are governed by the laws of India, and the courts of Lucknow, Uttar Pradesh have jurisdiction.',
        'BuySense will give at least 30 days\u2019 notice of any change to these terms. A change applies only after the supplier accepts the new version.',
      ] },
  ],
};

/**
 * Owner 18 Dec 2026: the RFQ commission is set per request. Wording shared by the 2026-12-18 and 2027-01-01 versions.
 * Nobody could accept 2027-01-01 before 1 Jan 2027, so changing its RFQ row changes no accepted agreement.
 */
const RFQ_PER_REQUEST_ROW = ['RFQ commission', 'Set per request', '0.5% to 10%, stated on each request', 'Order value excluding tax and shipping', '30 days after delivery, net of returns'];
const RFQ_PER_REQUEST_BULLET = 'RFQ commission: BuySense states its fee on each request for quotation, as a percentage of order value, before suppliers can quote. A supplier who quotes on that request accepts that fee for it. A fee is never added or raised after the supplier has quoted, and no RFQ commission is due on a request where BuySense stated no fee.';
const withPerRequestRfq = (sections: TermsSection[], firstBullet: (b: string) => boolean): TermsSection[] => sections.map((sec) => sec.heading !== 'Commission schedule' ? sec : { ...sec,
  table: { head: sec.table!.head, rows: sec.table!.rows.map((r) => r[0] === 'RFQ commission' ? RFQ_PER_REQUEST_ROW : r) },
  bullets: [RFQ_PER_REQUEST_BULLET, ...sec.bullets!.map((b) => firstBullet(b) ? b.replace(/^A (different|lower) rate/, (_m, w) => `For Business${sec.table!.rows.some((r) => r[0].startsWith('India')) ? ' and India sourcing desk' : ''} commissions, a ${w} rate`) : b)] });

/**
 * Version 2026-12-21 (owner 21 Dec 2026: "no % in contract ... project to project or business to business basis").
 * Only the fee section changes; every other clause stays word for word the same as 2026-12-17.
 * The 2027-01-01 version (fixed 1.5%/2%/3%) was withdrawn the same day: nobody could accept it before 1 Jan 2027.
 */
const PER_DEAL_FEES: TermsSection = {
  heading: 'Fees: agreed project by project',
  paragraphs: [
    'These terms set no commission percentage. BuySense’s fee is agreed separately for each project (a request for quotation) or each business deal, in writing, before the supplier quotes or supplies under it.',
    'The supplier pays one fee at most per completed transaction. A fee is due only on an order the buyer has paid for and has not cancelled or refunded.',
  ],
  table: { head: ['Arrangement', 'How the fee is agreed', 'Basis', 'Due when'], rows: [
    ['RFQ (project by project)', 'BuySense states its fee on the request before the supplier can quote; quoting on that request accepts that fee for it', 'Order value excluding tax and shipping, unless the written agreement says otherwise', '30 days after delivery, net of returns'],
    ['Business deal (business to business)', 'Agreed in a short signed order form or email naming the buyer, the fee and the start date', 'As stated in that agreement', '30 days after delivery, net of returns'],
    ['India sourcing desk order', 'Agreed in writing for each order before it is placed', 'As stated in that agreement', '30 days after delivery, net of returns'],
  ] },
  bullets: [
    'A fee is never added or raised after the supplier has quoted or agreed. No fee is due on a request or deal where no fee was agreed in writing.',
    "Shop dropship suppliers pay no commission: BuySense earns its margin by buying at the supplier's cost and selling at its own retail price.",
  ],
};
const perDealSections = (sections: TermsSection[]): TermsSection[] => sections.map((sec) => {
  if (sec.heading === 'Commission schedule') return PER_DEAL_FEES;
  if (sec.heading === 'Who these terms apply to') return { ...sec, table: { head: sec.table!.head, rows: [
    ['RFQ supplier', 'Shows business requests for quotation; buyers compare quotes by total cost', 'Quotes; ships accepted orders; pays the fee agreed for that request on completed orders'],
    ['Business supplier', 'Brings business buyers under an agreed deal (a framework or repeat order)', 'Supplies at the agreed prices; pays the fee agreed for that deal on completed orders'],
    sec.table!.rows[2]!,
  ] } };
  if (sec.heading === 'Invoicing, payment and disputes') return { ...sec, bullets: sec.bullets!.map((b) => b.replace('the rate and the fee', 'the agreed fee')) };
  return sec;
});

export const SUPPLIER_TERMS_VERSIONS: Record<string, SupplierTermsVersion> = {
  '2026-12-17': { version: '2026-12-17', effectiveFrom: '2026-12-17', schedule: '2026-12-17', rates: { ...SUPPLIER_DEFAULT_RATES }, savingsShare: 0.05, terms: SUPPLIER_TERMS },
  '2026-12-18': { version: '2026-12-18', effectiveFrom: '2026-12-18', schedule: '2026-12-18', rates: { business: SUPPLIER_DEFAULT_RATES.business }, savingsShare: 0.05, rfqFee: 'per_request',
    terms: { ...SUPPLIER_TERMS, sections: withPerRequestRfq(SUPPLIER_TERMS.sections, (b) => b.startsWith('A different rate')) } },
  '2026-12-21': { version: '2026-12-21', effectiveFrom: '2026-12-21', schedule: 'per-deal-2026-12-21', rates: {}, savingsShare: 0, rfqFee: 'per_request', feeModel: 'per_deal',
    terms: { ...SUPPLIER_TERMS, title: 'BuySense supplier terms: fees agreed per project, and dropship', sections: perDealSections(SUPPLIER_TERMS.sections) } },
};

/** The version a supplier accepts on this day: the latest one whose effectiveFrom has arrived. */
export function currentSupplierTermsVersion(now: Date = new Date()): SupplierTermsVersion {
  const day = now.toISOString().slice(0, 10);
  const v = Object.values(SUPPLIER_TERMS_VERSIONS).filter((x) => x.effectiveFrom <= day).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).pop();
  return v ?? SUPPLIER_TERMS_VERSIONS[SUPPLIER_TERMS_VERSION]!;
}
/** An approved version that starts later (published in advance so suppliers can read it). */
export function upcomingSupplierTermsVersion(now: Date = new Date()): SupplierTermsVersion | null {
  const day = now.toISOString().slice(0, 10);
  return Object.values(SUPPLIER_TERMS_VERSIONS).filter((x) => x.effectiveFrom > day).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0] ?? null;
}

export interface SupplierTermsState { terms_version?: string | null; terms_accepted_at?: string | Date | null; rfq_rate?: number | string | null; business_rate?: number | string | null; rate_agreement_ref?: string | null }

/** True when the supplier accepted a published version. Suppliers keep the version they accepted; a newer one is not forced on them. */
export const termsAccepted = (s: SupplierTermsState) => !!s.terms_version && !!SUPPLIER_TERMS_VERSIONS[s.terms_version] && !!s.terms_accepted_at;

/** The standard rates that apply to this supplier, from the version it accepted (null when none accepted). */
export function supplierStandardRates(s: SupplierTermsState): Partial<Record<SupplierFeeKind, number>> | null {
  return termsAccepted(s) ? SUPPLIER_TERMS_VERSIONS[s.terms_version!]!.rates : null;
}

/**
 * The commission agreement for one supplier and one fee kind, ready for transactionFee().
 * Returns null when the supplier has not accepted a published version, or its version has no such fee: then none may be charged.
 * An agreed custom rate must sit inside the ranges of the supplier's own version (for per-deal terms: 0.5% to 10% guard rails).
 */
export function supplierFeeAgreement(s: SupplierTermsState, kind: SupplierFeeKind, requestFee?: { rate: number | string | null | undefined; requestId: string } | null): FeeAgreement | null {
  if (!termsAccepted(s)) return null;
  const v = SUPPLIER_TERMS_VERSIONS[s.terms_version!]!;
  if (kind === 'rfq' && v.rfqFee === 'per_request') {
    // The fee stated on the request when the supplier quoted (rfq_quotes.fee_rate_shown). None stated → no RFQ commission.
    if (requestFee?.rate == null) return null;
    const rate = Number(requestFee.rate);
    if (!(rate >= RFQ_FEE_LIMITS.min && rate <= RFQ_FEE_LIMITS.max)) throw new Error(`RFQ fee ${rate} is outside ${RFQ_FEE_LIMITS.min}-${RFQ_FEE_LIMITS.max}`);
    return { kind, rate, agreementRef: `fee stated on RFQ ${requestFee.requestId}, accepted by quoting (terms ${v.version})`, schedule: v.schedule };
  }
  const standard = v.rates[kind];
  const custom = kind === 'rfq' ? s.rfq_rate : kind === 'business' ? s.business_rate : null;
  // Per-deal terms have no standard rate: only a fee agreed in writing (stored with its reference) can be charged.
  if (standard == null && !(v.feeModel === 'per_deal' && custom != null && s.rate_agreement_ref)) return null;
  const rate = custom != null ? Number(custom) : standard!;
  const r = FEE_SCHEDULES[v.schedule]!.ranges[kind]!;
  if (!(rate >= r.min && rate <= r.max)) throw new Error(`${kind} rate ${rate} is outside ${r.min}-${r.max}`);
  const at = new Date(s.terms_accepted_at as string).toISOString().slice(0, 10);
  const ref = custom != null && s.rate_agreement_ref ? `${s.rate_agreement_ref} (terms ${v.version})` : `supplier terms ${v.version} accepted ${at}`;
  return { kind, rate, agreementRef: ref, schedule: v.schedule };
}

/** True when this supplier's accepted version (or, before acceptance, today's version) prices RFQs per request. */
export function rfqFeePerRequest(s: SupplierTermsState, now: Date = new Date()): boolean {
  const v = termsAccepted(s) ? SUPPLIER_TERMS_VERSIONS[s.terms_version!]! : currentSupplierTermsVersion(now);
  return v.rfqFee === 'per_request';
}
