/**
 * BuySense's own affiliate programme (owner 24 Dec 2026: "who want to be our affiliates give them a link of our products ...
 * split 50-50 in our margin, if we are getting 5% give them 2.5%, on petite forest products give them 5%").
 * Pure maths and wording, shared by the API, the A38 agent and the pages. It covers only items BuySense sells itself:
 * partner-store items (Amazon, Awin, CJ, Admitad, Cuelinks) are out, because Amazon forbids rewarding others for using its links
 * (Associates Program Policies, Participation Requirements) and the networks have separate sub-network rules we have not cleared.
 */
export const AFFILIATE_MARGIN_SHARE = 0.5;
/** Petite Forest Studio items: a flat share of the item price the customer paid, delivery not counted. */
export const AFFILIATE_STUDIO_RATE = 0.05;
export const AFFILIATE_LINK_DAYS = 30;
export const AFFILIATE_HOLD_DAYS = 30;
export const AFFILIATE_CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** Rounds DOWN to the currency's minor unit, so a commission is never more than its share. */
const floorTo = (n: number, mu: number) => { const f = 10 ** mu; return Math.floor(n * f + 1e-6) / f; };

/** Half of what we keep on a sale after its costs. Null when a cost is unknown (a person then sets the amount); never negative. */
export function marginCommission(sale: number, cost: number | null, minorUnits = 2): number | null {
  if (cost == null || !Number.isFinite(cost) || !Number.isFinite(sale)) return null;
  return floorTo(Math.max(0, sale - cost) * AFFILIATE_MARGIN_SHARE, minorUnits);
}
export function studioCommission(itemPrice: number, minorUnits = 2): number {
  return floorTo(Math.max(0, itemPrice) * AFFILIATE_STUDIO_RATE, minorUnits);
}
/**
 * Powders (owner 24 Dec 2026): a flat share of the selling price, one for jars and one for bulk. The owner's figures are kept in the
 * database (Admin → Affiliates), not in this public code. Until they are set, a powder commission stays empty and is set by hand.
 */
export const AFFILIATE_POWDER_KEY = 'affiliate_powder_rates';
export interface AffiliatePowderRates { jar: number; bulk: number }
export function powderCommission(itemPrice: number, rate: number | null | undefined, minorUnits = 2): number | null {
  return rate == null ? null : floorTo(Math.max(0, itemPrice) * rate, minorUnits);
}
export const powderRateLine = (r: AffiliatePowderRates): string =>
  `Powders: ${+(r.jar * 100).toFixed(2)}% of the item price on jars and ${+(r.bulk * 100).toFixed(2)}% on bulk orders, not counting delivery or tax.`;
/** A site path with the affiliate's code, keeping any #anchor. */
export function affiliateLink(site: string, path: string, code: string): string {
  const [p, hash] = path.split('#');
  return `${site.replace(/\/$/, '')}${p}${p!.includes('?') ? '&' : '?'}aff=${code}${hash ? `#${hash}` : ''}`;
}
/** Puts the affiliate's code into a WhatsApp order message, so an order made in the chat can be credited. */
export function withAffiliateCode(text: string, code: string | null): string {
  if (!code || !AFFILIATE_CODE.test(code)) return text;
  return text.startsWith('Hi BuySense') ? text.replace('Hi BuySense', `Hi BuySense (affiliate code ${code})`) : `${text} (affiliate code ${code})`;
}

/**
 * How the commission is worked out. PRIVATE (owner 24 Dec 2026: do not show this on the site): only the API sends it, to people who
 * have joined and to the owner. Never import it, or the two commission functions above, in apps/web: that puts it in public files.
 */
export const AFFILIATE_RATES = [
  'Items BuySense sells and ships itself: half of our margin on the sale. Margin is the price paid, less any discount and our costs for that order (supplier, delivery, payment fees and provisions).',
  'Petite Forest Studio bonsai, terrariums and succulents: 5% of the item price the customer pays, not counting delivery.',
];

/** Public terms, without the rates. Any change to the rates or the wording needs a new version. */
export const AFFILIATE_TERMS = {
  version: '2026-12-24c',
  title: 'BuySense affiliate terms',
  sections: [
    { heading: 'What you earn', body: [
      'You earn a commission on items BuySense sells and ships itself, on powders ordered on WhatsApp, and on Petite Forest Studio bonsai, terrariums and succulents.',
      'Your commission rates are part of these terms. You see them on your private page and in your welcome email as soon as you join. If they do not suit you, do not use your link, or ask us to delete your details.',
      'The amounts on your private page are estimates for one item at today\'s price. The amount recorded for the actual order is the one that counts.'] },
    { heading: 'What does not earn', body: [
      'Products sold by other stores, including Amazon and any item with a "Buy from seller" button. We cannot share commission we earn from those stores.',
      'Your own orders, orders placed with a refer-a-friend code (those earn the referral reward instead), and cancelled, refunded or unpaid orders.'] },
    { heading: 'How a sale is credited', body: [
      `Your link is remembered in the visitor's browser for ${AFFILIATE_LINK_DAYS} days. If they use more than one affiliate's link, the latest one counts.`,
      'For items ordered on WhatsApp, your code is put into the order message. We record the sale once the customer has paid. If the customer deletes the code, we cannot credit the sale.'] },
    { heading: 'When you are paid', body: [
      `A commission becomes due ${AFFILIATE_HOLD_DAYS} days after the customer's payment reached us, if the order was not cancelled or refunded. Our founder approves each payout.`,
      'We pay by hand once a month when your due balance is at least ₹500 or US$10; smaller balances carry over. We email you to ask how you want to be paid, and never ask for a password or OTP.',
      'Tax is deducted where the law requires it, and you are responsible for your own taxes.'] },
    { heading: 'Rules', body: [
      'Say clearly that your link is an affiliate link or an ad, next to the link, as advertising rules in India, the US and elsewhere require.',
      'No spam, bulk unsolicited messages, fake reviews, false claims about products or prices, health or medical claims about food, or paid ads on the BuySense name. Do not present yourself as BuySense staff.',
      'You must be at least 18. We may suspend a code used against these rules and cancel commissions that came from breaking them.'] },
    { heading: 'Good to know', body: [
      'Joining is free. There are no targets, no recruitment rewards and no promised earnings: you earn only when someone buys.',
      'We can change or end the programme with notice by email. Sales already credited keep the terms they were made under.',
      'We keep your name, email, country and where you promote us, to run the programme. Ask info@buysense.online to delete them.',
      'Contracting party: Shashwatek Innovations Pvt Ltd, Lucknow, India. Indian law applies; courts of Lucknow.'] },
  ],
};
