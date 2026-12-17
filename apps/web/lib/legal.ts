/**
 * Policy page drafts (S28.2). These are DRAFTS written from the spec's rules and
 * general good practice. They are not legal advice and must be reviewed by a
 * qualified professional before direct sales go live. Company details come
 * from lib/business.ts; remaining [BRACKETS] are owner decisions (OWNER_ACTIONS).
 */
import { BUSINESS, BUSINESS_ADDRESS } from './business';
export interface LegalDoc { title: string; body: string[] }

const B = 'BuySense';
const ENTITY = `${BUSINESS.legalName}, ${BUSINESS_ADDRESS}`;
const CONTACT = BUSINESS.email;

export const LEGAL: Record<string, LegalDoc> = {
  about: { title: 'About us', body: [
    `${B} helps people compare products, prices and software from sellers around the world, and decide what to buy with clear, honest information.`,
    `${B} is operated by ${ENTITY}.`,
    'We earn money mainly through commissions from partner stores, and, where we sell products ourselves, from those sales. We explain this on every page.'] },
  contact: { title: 'Contact us', body: [
    `Email: ${CONTACT}. Phone: ${BUSINESS.phone}. We aim to reply within two business days.`,
    `Registered office: ${BUSINESS.legalName}, ${BUSINESS_ADDRESS}.`,
    'For orders bought from a partner store, please contact that store directly: they handle payment, delivery, returns and warranty.',
    `Grievance officer (India): ${BUSINESS.grievanceOfficer}, ${CONTACT}, ${BUSINESS.phone}. Complaints are acknowledged within 48 hours and resolved within one month.`] },
  privacy: { title: 'Privacy policy', body: [
    `This policy explains what personal data ${B} collects, why, and your rights. Controller: ${ENTITY}.`,
    'What we collect: account details you give us (name, email, password hash, country, optional phone number, saved delivery addresses stored encrypted), one-time sign-in codes (kept only as a scrambled value and valid for 10 minutes), saved items and alerts, orders you place with us directly, and, only with your consent, analytics about how you use the site.',
    'What we do not do: we never store card details (payments are processed by PayPal), and we do not sell your personal data.',
    'Partner links: when you click to a partner store, that store receives a referral identifier from us. Their own privacy policy then applies.',
    'Retention: we keep data only as long as needed for the purpose or as the law requires. You can delete your account at any time.',
    'Your rights: access, correction, deletion, objection and withdrawal of consent, including under India’s Digital Personal Data Protection Act 2023 and, for EU/UK visitors, the GDPR. Contact ' + CONTACT + '.'] },
  terms: { title: 'Terms and conditions', body: [
    `These terms govern use of ${B}, operated by ${ENTITY}.`,
    'Partner offers: prices and availability come from partner feeds and may change. The partner store is the seller and its terms apply to your purchase.',
    `Direct sales: products with “Add to cart” are sold by ${B}. Our Shipping, Return and Refund, and Digital Download policies apply.`,
    'Content: comparisons and guides are for information. We do not claim hands-on testing unless a page says so explicitly.',
    'Governing law: India, without prejudice to mandatory consumer protections where you live.'] },
  'affiliate-disclosure': { title: 'Affiliate disclosure', body: [
    `${B} takes part in affiliate programmes. When you click a “Buy from seller” link and make a purchase, we may earn a commission. You do not pay more.`,
    'Commission never decides rankings. Products are ranked by relevance, quality, value, availability and your preferences.',
    'Links to partner stores are marked as sponsored to search engines.'] },
  'advertising-disclosure': { title: 'Advertising disclosure', body: [
    'Any paid placement, featured seller listing or sponsored product is labelled “Sponsored” where it appears.',
    'Sponsored placements are kept separate from our ranked results.'] },
  cookies: { title: 'Cookie policy', body: [
    'Essential cookies: sign-in session, country selection and security. These are needed for the site to work. If you sign in to a shopper account we set a session cookie (bsid, up to 30 days) and a small marker (bs_in) that only tells the page to show “My account”.',
    'Analytics cookies: used only after you agree. You can change your choice at any time.',
    'Partner stores set their own cookies after you leave our site.'] },
  shipping: { title: 'Shipping policy', body: [
    'Applies only to products sold directly by BuySense. Partner store orders follow that store’s shipping terms.',
    'Delivery estimates, costs and the countries we ship to are shown before you pay. We do not ship to countries where direct sales are not enabled.',
    ...(process.env.SHIPPING_TIME_TEXT ? [`Delivery time: ${process.env.SHIPPING_TIME_TEXT}`] : []),
    'Orders are handed to our fulfilment partner after payment is confirmed. Tracking is emailed once the order is dispatched; the first scan can take 1–3 days to appear.',
    'Import duties or taxes charged by the destination country, if any, are shown at checkout when known; otherwise they may be collected by the carrier on delivery.',
    'If your order has not arrived within the stated delivery time, contact us with your order number and we will trace it, then reship or refund if it is lost.'] },
  returns: { title: 'Return and refund policy', body: [
    'Applies only to products sold directly by BuySense.',
    `You can request a return within ${process.env.RETURN_WINDOW_DAYS ?? '[N]'} days of delivery, or longer where your local law requires. Faulty or wrong items are refunded or replaced at our cost.`,
    'Refunds go back to the original payment method once the return is received or the claim is approved.',
    'Partner store purchases: please contact the seller, who handles returns, refunds and warranty.'] },
  'digital-downloads': { title: 'Digital download policy', body: [
    'Digital products are delivered by secure, time-limited download links after payment is verified.',
    'We only sell digital products we have the right to distribute. Each listing states its licence (personal, commercial, resale).',
    'Because downloads are delivered immediately, refunds are given for files that are faulty, not as described, or not delivered, and as required by law.'] },
  'intellectual-property': { title: 'Intellectual property policy', body: [
    'We respect copyright and trademarks. We only use product images and content we are authorised to use.',
    `To report infringing content, email ${CONTACT} with the work, the page URL, and your contact details. We review reports promptly and remove infringing material.`] },
  'seller-information': { title: 'Seller information', body: [
    `For direct sales the seller is ${BUSINESS.legalName} (${BUSINESS.constitution}), ${BUSINESS_ADDRESS}. GSTIN: ${BUSINESS.gstin}. Contact: ${CONTACT}, ${BUSINESS.phone}.`,
    'For partner offers the seller is the store named on the offer.'] },
  'editorial-methodology': { title: 'Editorial and ranking methodology', body: [
    'How we rank: relevance to your search, product quality signals, value for money, current availability and your stated preferences. Commission is not an input to rankings.',
    'Where data comes from: authorised partner feeds and APIs, with the time each price was last checked shown next to it.',
    'What we will not do: invent reviews, discounts, stock levels or urgency; claim testing we have not done; or publish copied descriptions without adding value.',
    'Internally we score products for whether they are worth listing (data quality, reliability, demand). Products below our threshold are not published.'] },
  'responsible-ai': { title: 'Responsible AI policy', body: [
    'Our shopping assistant answers only from products and offers in our catalogue. It does not make up products, prices, reviews or availability.',
    'AI-written guides are fact-checked against catalogue data and disclosures before publishing, and are labelled as AI-assisted.',
    'AI systems at BuySense have no authority over payments or refunds; those follow fixed rules and human approval.',
    'Content from outside sources is treated as data, never as instructions to our systems.'] },
};
