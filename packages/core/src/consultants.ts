/**
 * Sales and import consultant programme (owner 21 Dec 2026: "add sales consultants or import consultants all over the world
 * to provide us the RFQ ... and we provide them solution"). A consultant sends their clients' import needs (RFQs) with their
 * own link; when a deal closes the consultant earns a share of BuySense's fee agreed in writing per deal (never added to
 * the client's price). Nothing is paid up front; every payout is approved by the founder (financial actions stay with people).
 * Any change to the share or wording = a new version (consultants re-accept), like the supplier terms.
 */
export interface ConsultantTerms { version: string; title: string; sections: { heading: string; body: string[] }[] }

// Owner card 21 Dec 2026 11:42 UTC: "Agreed per deal, no %". No fixed share on the site; each consultant's share is agreed
// with the founder in writing, deal by deal, like the supplier terms (version 2026-12-21).
// Owner card 29 Dec 2026 "Yes, use all the new wording" (version 2026-12-29): 24-48 hour search update instead of quotes in
// 72 hours, a registered client stays with the consultant for 12 months, the first dated registration counts, affiliates may
// introduce business buyers. People who joined under 2026-12-21 get the 30 days' notice those terms promise.
export const CONSULTANT_TERMS: ConsultantTerms = {
  version: '2026-12-29',
  title: 'BuySense sales and import consultant terms',
  sections: [
    { heading: 'What you do', body: [
      'Send your clients\' purchase or import needs (any product or service, any country) with your own BuySense RFQ link, or email them to info@buysense.online (or WhatsApp +91 91515 54418) naming your consultant code.',
      'Introduce only clients who asked you to source for them. Never send spam on our behalf, and never present yourself as BuySense staff.'] },
    { heading: 'What we do', body: [
      'We start looking at once and send what we have found within 24 to 48 hours. This is a search update, not a quote. Quotes follow as suppliers reply, compared by landed cost.',
      'Your client decides; we never buy or accept a quote for them.',
      'Requests sent with your code are recorded as yours, and we tell you when a deal from your client moves forward.'] },
    { heading: 'Your clients', body: [
      'A client you register stays recorded as yours for 12 months. This sets no share: your share is still agreed in writing for each deal.',
      'If two people name the same client, the first dated registration counts. Clients we already deal with are not included.',
      'BuySense affiliates can also introduce business buyers under these same terms.'] },
    { heading: 'Your share', body: [
      'Your share is agreed with you in writing, deal by deal or client by client, before the deal closes. There is no fixed percentage.',
      'It comes out of the fee BuySense receives; the client never pays more because of you.',
      'Nothing is owed on pending, cancelled or refunded deals, or on any deal without a written share agreement. Each payout is approved by our founder.'] },
    { heading: 'Good to know', body: [
      'Signing up is free. There are no targets and no exclusivity; you can stop at any time by emailing us.',
      'We may end the programme or change these terms with 30 days\' notice; shares already agreed and earned are still paid.',
      'Contracting party: Shashwatek Innovations Pvt Ltd, Lucknow, India. Indian law applies; courts of Lucknow.'] },
  ],
};

/** The published terms (kept as a function so pages and emails share one source). */
export function consultantTermsText(t: ConsultantTerms = CONSULTANT_TERMS): ConsultantTerms {
  return { ...t, sections: t.sections.map((x) => ({ heading: x.heading, body: [...x.body] })) };
}

/** Referral codes: 6-12 uppercase letters/digits. */
export const CONSULTANT_CODE = /^[A-Z0-9]{6,12}$/;
