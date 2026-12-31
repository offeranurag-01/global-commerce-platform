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
/** Owner-approved return window (17 Dec 2026): 30 days; RETURN_WINDOW_DAYS may only lengthen it. */
const RETURN_DAYS = Math.max(30, Number(process.env.RETURN_WINDOW_DAYS) || 30);

export const LEGAL: Record<string, LegalDoc> = {
  about: { title: 'About us', body: [
    `${B} helps people compare products, prices and software from sellers around the world, and decide what to buy with clear, honest information.`,
    `${B} is operated by ${ENTITY}.`,
    'We earn money mainly through commissions from partner stores, and, where we sell products ourselves, from those sales. We explain this on every page.',
    // 25 Dec 2026 (Merchant Center "Misrepresentation"): say plainly who we are and how each kind of order works.
    `Who we are. ${BUSINESS.legalName} is a private limited company registered in India in 2025 (CIN U78100UP2025PTC227044) and recognised as a startup by DPIIT. Our office is at ${BUSINESS_ADDRESS}. You can reach us at ${CONTACT} or ${BUSINESS.phone}.`,
    'Two kinds of offers. Items marked "Sold by BuySense" are sold by us: you pay us, and our supplier, CJdropshipping, packs and ships the order from its own warehouse in the US or abroad. We handle your questions, returns and refunds under our shipping and return policies. Items marked "Partner store" are sold by another shop: the link takes you to that shop, which handles payment, delivery and returns, and we may earn a commission at no extra cost to you.',
    'For businesses, we also take purchase requirements and look for suppliers who can meet them. That service is free to post, and it is not a guarantee of a supplier or a price.',
    'What we do not do: we do not invent reviews, ratings or stock levels, and commission never changes the order in which we rank products.'] },
  contact: { title: 'Contact us', body: [
    `Email: ${CONTACT}. Phone: ${BUSINESS.phone}. We aim to reply within two business days.`,
    `Registered office: ${BUSINESS.legalName}, ${BUSINESS_ADDRESS}.`,
    'For orders bought from a partner store, please contact that store directly: they handle payment, delivery, returns and warranty.',
    `Grievance officer (India): ${BUSINESS.grievanceOfficer}, ${CONTACT}, ${BUSINESS.phone}. Complaints are acknowledged within 48 hours and resolved within one month.`] },
  privacy: { title: 'Privacy policy', body: [
    `This policy explains what personal data ${B} collects, why, and your rights. Controller: ${ENTITY}.`,
    'What we collect: account details you give us (name, email, password hash, country, optional phone number, saved delivery addresses stored encrypted), one-time sign-in codes (kept only as a scrambled value and valid for 10 minutes), saved items and alerts, orders you place with us directly, and, only with your consent, analytics about how you use the site.',
    'What we do not do: we never store card details (payments are processed by PayPal, and in India by Cashfree Payments), and we do not sell your personal data.',
    'India orders paid online: we keep your name, mobile number, email, delivery address (stored encrypted) and the items you bought, to deliver the order, send your receipt and handle any return. Cashfree receives your name, mobile number, email and the order amount to take the payment. We never see or store your card, UPI or bank details.',
    'WhatsApp: if you tick the WhatsApp box on our quote request or supplier form, we keep the number you give, the exact wording you agreed to and the date, and use them only to contact you on WhatsApp about your requests, matching buyers or suppliers, and quotes. Without the tick we never message you on WhatsApp first. Reply STOP on WhatsApp or email ' + CONTACT + ' to stop; we then mark the consent as withdrawn. Clicking a “Chat on WhatsApp” button opens WhatsApp with a message you can edit before sending; WhatsApp (Meta) then processes the chat under its own privacy policy. We count those clicks per day and country only, with no cookie or identifier. If you write to our WhatsApp business number and it is connected to our website, we keep your number, your WhatsApp name and the messages (stored encrypted) for up to 12 months, to answer you.',
    'Partner links: when you click to a partner store, that store receives a referral identifier from us. Their own privacy policy then applies.',
    'Affiliate links: if you arrive through a BuySense affiliate\u2019s link, your browser remembers that affiliate\u2019s code for 30 days so a purchase can be credited to them. We count visits per affiliate per day, and how many were by someone who really used the page, with nothing about you. The affiliate sees the item, amount and date of a sale, never your name or contact details. If you order on WhatsApp, the code is shown in the message and you can delete it.',
    'Purchasing opportunity newsletter: if you sign up on our newsletter page, we keep your email address, the wording you agreed to, the date and your IP address, and use them only to send you that newsletter, at most one email a day. It is a separate list from our weekly shopping picks. Every email has a link that stops it with one click.',
    'Price Watch: we keep the email, product, maximum price, brand and country you give us until the watch ends or you stop it, and use them only to email matching offers.',
    `Browser extension: on product pages of shopping websites (or when you click “Compare this page”) the ${B} extension sends the product name it reads from the page and the store’s country to ${B} to look up other offers. It collects no browsing history, no personal data and sets no cookies; turn it off in its popup at any time.`,
    `Website widgets: ${B} widgets shown on other websites load from our site in an iframe and set no cookies on those websites.`,
    'Google ads: where Google AdSense ads appear on our pages, third-party vendors, including Google, use cookies to serve ads based on your prior visits to this and other websites. Google’s advertising cookies let it and its partners serve ads based on those visits. You can opt out of personalised advertising at https://www.google.com/settings/ads, or opt out of some third-party vendors’ cookies at https://www.aboutads.info/choices. Ads are kept off product and checkout pages.',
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
    `Our own affiliates: people who recommend ${B} can earn a commission when you buy an item we sell ourselves. The price you pay is the same.`,
    'Links to partner stores are marked as sponsored to search engines.'] },
  'advertising-disclosure': { title: 'Advertising disclosure', body: [
    'Any paid placement, featured seller listing or sponsored product is labelled “Sponsored” where it appears.',
    'Sponsored placements are kept separate from our ranked results.'] },
  cookies: { title: 'Cookie policy', body: [
    'Counting without cookies: we count page views and form use as daily totals by page, source and country. The country comes from your device’s time zone or our network provider. We store no IP address and no identifier with these counts.',
    'Essential cookies: sign-in session, country selection and security. These are needed for the site to work. If you sign in to a shopper account we set a session cookie (bsid, up to 30 days) and a small marker (bs_in) that only tells the page to show “My account”.',
    'Analytics cookies: used only after you agree. You can change your choice at any time.',
    'Advertising cookies: where Google AdSense ads appear, Google and its partners may set cookies to serve and measure ads (see our Privacy policy for how to opt out).',
    'Partner stores set their own cookies after you leave our site.'] },
  // Shipping and returns: final text approved by the owner on 17 Dec 2026 (decision card, "Approve as written").
  // 24 Dec 2026: Singapore and Canada added to "Where we ship", "Delivery cost" and "Duties and taxes" (owner opened both; merge card).
  shipping: { title: 'Shipping policy', body: [
    'This policy applies only to products sold directly by BuySense. Orders placed on a partner store follow that store’s shipping terms.',
    'Where we ship. We currently ship BuySense orders to the United States, Singapore and Canada. Checkout only offers the countries we can deliver to.',
    // 25 Dec 2026: India section for our own jars and plants paid online (Cashfree). Needs the owner's OK on the merge card.
    'India: our own products. Our powder jars, plants and terrariums are sent anywhere in India. The price on the product page includes GST, and one delivery charge per order is shown on the page and at checkout before you pay; nothing is added afterwards. We pack and send India orders within 3 business days of payment and email or message you when the parcel leaves. Courier delivery then usually takes 2-7 days, depending on the PIN code. Live plants are packed to travel and sent early in the week so they do not wait in a depot over a weekend. Bulk powders (from 10 kg) are quoted on WhatsApp, with delivery confirmed before you pay.',
    'Delivery cost. Delivery is included in the price you see. Checkout shows the item price, delivery, any tax and the total before you pay, and we add nothing afterwards. For Canada, see Duties and taxes below.',
    'Who fulfils your order. BuySense is run by Shashwatek Innovations Private Limited in Lucknow, India. We do not hold stock ourselves: our supplier, CJdropshipping, packs and ships each order from its own warehouse, either in the US or in China, and the product page shows the delivery estimate for your country.',
    'Delivery time. Each product page and checkout shows the supplier’s delivery estimate before you pay. Items shipped from a US warehouse usually arrive in about 3-7 days. Items shipped from the supplier’s warehouse in China usually take about 7-15 days, and longer around holidays. These are supplier estimates, not guarantees.',
    'Processing and tracking. We send your order to our fulfilment partner once your payment is confirmed by PayPal. We email tracking as soon as the order ships. The first tracking scan can take 1-3 days to appear.',
    'Duties and taxes. For US orders, the total at checkout is everything we charge you; we add nothing afterwards. Since 2025 the US charges import duty on low-value parcels from abroad, so if a carrier asks you to pay duty or a fee on delivery, contact us before you pay. For Singapore orders, parcels worth S$400 or less are normally delivered without GST or duty to pay. For Canadian orders, Canadian GST/HST, any duty and a courier handling fee may be charged to you by the courier on delivery; we cannot collect them at checkout, and the product page and checkout say so before you pay. Any tax we charge is shown at checkout.',
    'Late or lost orders. If your order has not arrived 10 days after the latest estimated delivery date, contact us with your order number. We will trace it and, if it is lost, reship it or refund you in full, whichever you prefer.',
    'Wrong address. Please check your address at checkout. If a parcel is returned because the address was wrong, we can reship it once the new delivery cost is paid, or refund the item price.',
    'Cancellations. You can cancel free of charge until your order has been sent to our fulfilment partner. Email us with your order number and we will refund you in full.',
    `Questions: ${CONTACT}, with your order number.`] },
  returns: { title: 'Return and refund policy', body: [
    'This policy applies only to products sold directly by BuySense. Purchases made on a partner store (for example Amazon) are handled by that store, including returns, refunds and warranty.',
    `Damaged, faulty or wrong items. Tell us within ${RETURN_DAYS} days of delivery and send a photo of the problem. We will refund you in full or send a replacement, at our cost. You do not need to send the item back unless we ask, and if we do, we pay the postage.`,
    `Change of mind. You can return most items within ${RETURN_DAYS} days of delivery, unused and in their original packaging. Email us first and we will give you the return address. Return postage is paid by you. We refund the item price once the return arrives.`,
    'Items that cannot be returned for change of mind. Made-to-order printed products, and opened earbuds, cosmetics and other hygiene items. These are still covered above if they arrive damaged, faulty or wrong.',
    'How refunds are paid. Refunds go back to the original payment method through PayPal, within 5 business days of approval. Your bank or card may take a few more days to show it. We never refund in store credit unless you ask for it.',
    // 25 Dec 2026: India own products (Cashfree). Needs the owner's OK on the merge card.
    'India: our own jars, plants and terrariums. If an item arrives damaged, wrong or, for a live plant, dead or badly damaged, tell us within 48 hours of delivery with a photo and we will send a replacement or refund you in full. Opened powder jars and live plants cannot be returned for change of mind, because they are food and living goods; unopened jars can be returned within 7 days of delivery, at your postage cost. You can cancel free of charge until the order is sent. Refunds for India orders paid online go back to the same UPI, card or bank account through Cashfree within 5-7 business days of approval.',
    'Your legal rights. This policy does not reduce any rights you have under the consumer law where you live.',
    `To start a return or claim, email ${CONTACT} with your order number and, for a damaged or wrong item, a photo.`] },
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

/**
 * Pages that are not unreviewed policy drafts (25 Dec 2026): plain information about us, and the shipping and returns pages the
 * owner approved on 17 Dec. Every other page keeps its "Draft pending legal review" line until a professional has read it.
 */
const NOT_DRAFTS = new Set(['about', 'contact', 'seller-information', 'editorial-methodology', 'responsible-ai', 'shipping', 'returns']);
export const isUnreviewedPolicy = (slug: string): boolean => !NOT_DRAFTS.has(slug);
