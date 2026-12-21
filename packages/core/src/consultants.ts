/**
 * Sales and import consultant programme (owner 21 Dec 2026: "add sales consultants or import consultants all over the world
 * to provide us the RFQ ... and we provide them solution"). A consultant sends their clients' import needs (RFQs) with their
 * own link; when a deal closes and BuySense is paid its fee, the consultant earns a share of THAT fee (never added to the
 * client's price). Nothing is paid up front; every payout is approved by the founder (financial actions stay with people).
 * Any change to the share or wording = a new version (consultants re-accept), like the supplier terms.
 */
export interface ConsultantTerms { version: string; share: number; months: number; title: string; sections: { heading: string; body: string[] }[] }

export const CONSULTANT_TERMS: ConsultantTerms = {
  version: '2026-12-21', share: 0.25, months: 12,
  title: 'BuySense sales and import consultant terms',
  sections: [
    { heading: 'What you do', body: [
      'Send your clients\' purchase or import needs (any product or service, any country) with your own BuySense RFQ link, or email them to info@buysense.online naming your consultant code.',
      'Introduce only clients who asked you to source for them. Never send spam on our behalf, and never present yourself as BuySense staff.'] },
    { heading: 'What we do', body: [
      'We look for suppliers and aim to send quotes within 72 hours, compared by landed cost. Your client decides; we never buy or accept a quote for them.',
      'We tell you when a deal from your client closes and what BuySense earned on it.'] },
    { heading: 'Your share', body: [
      'You earn {share} of the fee BuySense actually receives on each completed deal from a client you introduced, for {months} months from that client\'s first request.',
      'The client never pays more because of you: your share comes out of our fee.',
      'Nothing is owed on pending, cancelled or refunded deals. A deal counts once the buyer has paid, the goods or service are delivered and the 30-day return window has passed.',
      'We pay by bank transfer or PayPal within 15 days of the month end in which the deal counted, after we have your payment and tax details. Each payout is approved by our founder.'] },
    { heading: 'Good to know', body: [
      'Signing up is free. There are no targets and no exclusivity; you can stop at any time by emailing us.',
      'We may end the programme or change these terms with 30 days\' notice; shares already earned are still paid.',
      'Contracting party: Shashwatek Innovations Pvt Ltd, Lucknow, India. Indian law applies; courts of Lucknow.'] },
  ],
};

/** The terms with the share and months filled in, for pages and emails. */
export function consultantTermsText(t: ConsultantTerms = CONSULTANT_TERMS): ConsultantTerms {
  const fill = (s: string) => s.replace('{share}', `${Math.round(t.share * 100)}%`).replace('{months}', String(t.months));
  return { ...t, sections: t.sections.map((x) => ({ heading: x.heading, body: x.body.map(fill) })) };
}

/** Consultant's share of a fee BuySense received (deterministic, 2 decimals). */
export function consultantShare(feeReceived: number, t: ConsultantTerms = CONSULTANT_TERMS): number {
  if (!(feeReceived > 0)) return 0;
  return Math.round(feeReceived * t.share * 100) / 100;
}

/** Referral codes: 6-12 uppercase letters/digits. */
export const CONSULTANT_CODE = /^[A-Z0-9]{6,12}$/;
