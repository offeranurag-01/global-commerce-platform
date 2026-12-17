import { COMMISSION_RANGES, type FeeAgreement, type FeeKind } from './monetization.js';

/**
 * BuySense supplier terms (owner item 8). Text approved by the founder on 17 Dec 2026 ("Approve with defaults").
 * Changing any wording or rate here is a change to a binding agreement: it needs the founder's OK and a NEW version,
 * so that suppliers accept the new text again. Acceptance is stored per supplier with the version it applies to.
 */
export const SUPPLIER_TERMS_VERSION = '2026-12-17';

/** Default commission rates for suppliers who accept the terms without a separately agreed rate. Inside COMMISSION_RANGES. */
export const SUPPLIER_DEFAULT_RATES: Record<'rfq' | 'business', number> = { rfq: 0.01, business: 0.015 };

export interface TermsSection { heading: string; paragraphs?: string[]; bullets?: string[]; table?: { head: string[]; rows: string[][] } }

export const SUPPLIER_TERMS: { title: string; party: string; sections: TermsSection[] } = {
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

export interface SupplierTermsState { terms_version?: string | null; terms_accepted_at?: string | Date | null; rfq_rate?: number | string | null; business_rate?: number | string | null; rate_agreement_ref?: string | null }

export const termsAccepted = (s: SupplierTermsState) => s.terms_version === SUPPLIER_TERMS_VERSION && !!s.terms_accepted_at;

/**
 * The commission agreement for one supplier and one fee kind, ready for transactionFee().
 * Returns null when the supplier has not accepted the current terms: then no commission may be charged.
 */
export function supplierFeeAgreement(s: SupplierTermsState, kind: Extract<FeeKind, 'rfq' | 'business'>): FeeAgreement | null {
  if (!termsAccepted(s)) return null;
  const custom = kind === 'rfq' ? s.rfq_rate : s.business_rate;
  const rate = custom != null ? Number(custom) : SUPPLIER_DEFAULT_RATES[kind];
  const r = COMMISSION_RANGES[kind];
  if (!(rate >= r.min && rate <= r.max)) throw new Error(`${kind} rate ${rate} is outside ${r.min}-${r.max}`);
  const at = new Date(s.terms_accepted_at as string).toISOString().slice(0, 10);
  const ref = custom != null && s.rate_agreement_ref ? `${s.rate_agreement_ref} (terms ${SUPPLIER_TERMS_VERSION})` : `supplier terms ${SUPPLIER_TERMS_VERSION} accepted ${at}`;
  return { kind, rate, agreementRef: ref };
}
