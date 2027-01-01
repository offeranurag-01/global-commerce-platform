/**
 * WhatsApp contact (owner 23 Dec 2026). One setting: env WHATSAPP_NUMBER (digits only, with country code),
 * defaulting to the owner's business number. Links are plain wa.me links: the visitor starts the chat, so no
 * WhatsApp API, account or cost is involved. Messaging people first needs their opt-in (see WHATSAPP_CONSENT_TEXT).
 */
export const WHATSAPP_DEFAULT_NUMBER = '919151554418';

/** Digits only, 8-15 long (E.164 without '+'), or null. */
export function whatsappDigits(value: string | null | undefined): string | null {
  const d = String(value ?? '').replace(/[\s().-]/g, '').replace(/^\+/, '').replace(/^00/, '');
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

/** A phone number, or the id WhatsApp gives us for a person who uses a username (e.g. "IN.1349120865530274"); null for anything else. */
export function whatsappContact(value: string | null | undefined): string | null {
  const v = String(value ?? '').trim();
  return /^[A-Z]{2}\.(ENT\.)?[A-Za-z0-9]{1,128}$/.test(v) ? v : whatsappDigits(v);
}

/** https://wa.me/<number>?text=..., or null when the number is missing or invalid. */
export function whatsappLink(text?: string, number?: string): string | null {
  // An empty setting means "use the default". Next inlines an unset env var as '' (23 Dec: '' ?? default hid every button).
  const configured = number || (typeof process !== 'undefined' ? process.env?.WHATSAPP_NUMBER : undefined) || WHATSAPP_DEFAULT_NUMBER;
  const n = whatsappDigits(configured);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export const WHATSAPP_BUY_TEXT = 'Hi BuySense, I want to buy: ';
export const WHATSAPP_SUPPLY_TEXT = 'Hi BuySense, I want to supply: ';

/** Exact wording of the opt-in tick; stored with each consent. Change the version when the wording changes. */
export const WHATSAPP_CONSENT_VERSION = '2026-12-23';
export const WHATSAPP_CONSENT_TEXT = 'BuySense may contact me on WhatsApp at this number about my requests, matching buyers or suppliers, and quotes. I can stop this at any time by replying STOP on WhatsApp or emailing info@buysense.online.';

/** The whole message is a request to stop (English or Hindi). "Please stop by our office" is not one. */
export function isWhatsappStop(text: string | null | undefined): boolean {
  const t = String(text ?? '').trim().toLowerCase().replace(/[.!,\s]+/g, ' ').trim();
  return /^(please |pls )?(stop|unsubscribe|opt out|opt-out|stop messaging( me)?|stop (sending )?(me )?messages|do not (message|contact) me|don'?t (message|contact) me|remove me|remove my number|band karo|message mat karo|मैसेज बंद करो|बंद करो)( please)?$/.test(t);
}

/**
 * Owner's standing rule: a price we offer, a payment, a contract or a promise goes to the owner before we reply. True when a
 * reply names money or such a commitment, so it can be sent only once the owner's yes is confirmed. Asking for a price is fine.
 */
export function replyNeedsOwnerYes(text: string): boolean {
  const cur = '(?:₹|\\$|€|£|rs\\.?|inr|usd|eur|gbp|aed|sar|dirhams?|dollars?|rupees?|euros?|pounds?)';
  return new RegExp(`${cur}\\s*\\d|\\d[\\d,.]*\\s*(?:k|lakh|crore|million)?\\s*(?:/-|${cur}(?![a-z]))|\\d\\s*(?:%|percent)`, 'i').test(text)
    || /\b(payments?|pay|paid|advance|deposit|invoice|contracts?|agreements?|guarantee[ds]?|refunds?|discounts?|upi|ifsc|bank (account|details)|we (promise|commit))\b/i.test(text);
}

/** WhatsApp lets a business answer freely for 24 hours after the person's last message. */
export const WHATSAPP_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * The fixed texts we may send first (owner approves the wording, then Meta). Same words as at Meta, where {{name}} is {{1}} and so on.
 * Meta's name = the key + WHATSAPP_TEMPLATE_SUFFIX (the copies with line breaks; the first ones, without the suffix, stay approved at Meta). Change the wording only together with the template at Meta.
 */
export const WHATSAPP_TEMPLATES = {
  request_received: { label: 'Request received (buyer)', fields: ['name', 'product and quantity'], text: 'Hello {{1}},\n\nThis is Team BuySense.\n\nWe have received your request for {{2}} and have started searching for suppliers.\n\nReply here if anything has changed.\n\nReply STOP to end these messages.' },
  one_detail_missing: { label: 'One detail missing (buyer)', fields: ['name', 'product', 'question'], text: 'Hello {{1}},\n\nThis is Team BuySense.\n\nTo continue with your request for {{2}}, we need one more detail: {{3}}.\n\nPlease reply here.\n\nReply STOP to end these messages.' },
  search_update: { label: 'Search update (buyer)', fields: ['name', 'product'], text: 'Hello {{1}},\n\nThis is Team BuySense.\n\nWe have an update on your request for {{2}}.\n\nReply YES and we will send you what we have found so far.\n\nReply STOP to end these messages.' },
  price_request: { label: 'Price request (supplier)', fields: ['name', 'product, specification and quantity', 'place of delivery'], text: 'Hello {{1}},\n\nThis is Team BuySense.\n\nA buyer has asked us for {{2}}.\n\nPlace of delivery: {{3}}.\n\nCan you supply this? If so, please reply with your price, delivery time and minimum order.\n\nReply STOP to end these messages.' },
  price_request_reminder: { label: 'Price request reminder (supplier)', fields: ['name', 'product and quantity'], text: 'Hello {{1}},\n\nThis is Team BuySense.\n\nWe are still waiting for your reply about {{2}}.\n\nIf you can supply it, please send your price here.\n\nIf not, reply NO and we will close this request.\n\nReply STOP to end these messages.' },
  asked_for_whatsapp: { label: 'You asked us to write here', fields: ['name', 'subject'], text: 'Hello {{1}},\n\nThis is Team BuySense.\n\nYou asked us to contact you on WhatsApp about {{2}}.\n\nPlease reply here and we will continue in this chat.\n\nReply STOP to end these messages.' },
} as const;
export const WHATSAPP_TEMPLATE_SUFFIX = '_lines';
export type WhatsappTemplateKey = keyof typeof WHATSAPP_TEMPLATES;

/** The finished text, or null when a value is missing, too long, or holds a line break, tab or link (Meta refuses the first three). */
export function whatsappTemplateText(key: WhatsappTemplateKey, values: string[]): string | null {
  const t = WHATSAPP_TEMPLATES[key]; const v = values.map((x) => x.trim());
  if (v.length !== t.fields.length || v.some((x) => !x || x.length > 200 || /[\r\n\t]| {4,}|\{\{|https?:|www\./i.test(x))) return null;
  return t.text.replace(/\{\{(\d)\}\}/g, (_, n) => v[Number(n) - 1]);
}

/** Paid messages we start ourselves, all people together, in 24 hours (keeps the cost under about USD 0.80 even in the dearest country). */
export const WHATSAPP_FIRST_PER_DAY = 5;

/* Sorting enquiries (owner's mission of 31 Dec 2026, point 5). Fixed rules, no AI, and nothing is sent because of them. */
export type WhatsappKind = 'buyer' | 'supplier' | 'other';

/** What a message itself says. Our own link texts start with "Hi BuySense, ...". null = it does not say, so a person decides. */
export function whatsappKind(text: string): WhatsappKind | null {
  const t = text.toLowerCase();
  if (/\bbuy ?sense\b/.test(t)) {
    const rest = t.replace(/\bbuy ?sense(\.online)?\b/g, ' ');
    if (/\b(want to supply|can supply|supplier|manufacturer|we (make|manufacture|sell|supply|export))\b/.test(rest)) return 'supplier';
    if (/\b(want to buy|like to order|want to order|need|looking for|buyer|purchase|require)\b/.test(rest)) return 'buyer';
    return null;
  }
  return /\bai ?yuva\b/.test(t) ? 'other' : null; // the owner's other business: not ours to answer
}

/** In one of our own link texts only the part after the last colon was typed by the person; the rest is our wording. */
const typed = (s: string) => (/^\s*hi buysense, i('d like to order| want to (buy|supply)):/i.test(s) ? s.slice(s.lastIndexOf(':') + 1) : s).trim();
const QUANTITY = /\d[\d,.]*\s*(?:x\s*)?(?:pcs?|pieces?|units?|nos?|kgs?|kilos?|g|grams?|tons?|tonnes?|mt|quintals?|lit(?:er|re)s?|l|ml|bags?|box(?:es)?|cartons?|containers?|sets?|pairs?|rolls?|sheets?|met(?:er|re)s?|m|feet|ft|sq\.? ?(?:m|ft)|jars?|bottles?|packs?|dozens?|per (?:day|week|month|year))\b|\b(?:quantity|qty)\s*:?\s*\d|^\s*\d[\d,.]*\s*$/i;
let countries: RegExp | undefined;
const place = (s: string) => {
  if (!countries) {
    const n = new Intl.DisplayNames(['en'], { type: 'region' }); const all = ['UAE', 'USA', 'UK', 'Dubai', 'England', 'Scotland'];
    for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); const x = n.of(c); if (x && x !== c && x.length > 3 && !/unknown|pseudo/i.test(x)) all.push(x); }
    countries = new RegExp(`(?<![\\p{L}])(?:${all.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'iu');
  }
  return countries.test(s) || /\b(?:deliver(?:y|ed)?|ship(?:ped|ping|ment)?|send|port|cif|fob)\b[^.\n]{0,20}?\b(?:to|at|in|of)\s*:?\s*\p{L}{3,}/iu.test(s) || /\b(?:pin|pincode|zip|postcode)\D{0,8}\d{4,6}\b/i.test(s);
};

/** The details still missing from what the person wrote, as questions. A guess for the reader, who checks it before asking. */
export function whatsappMissing(kind: WhatsappKind, messages: string[]): string[] {
  if (kind === 'other') return [];
  const mine = messages.map(typed); const all = mine.join('\n');
  // The words in front of the last colon name the product when they ordered from a product page.
  const named = messages.some((m) => /^\s*hi buysense, i'd like to order:/i.test(m)) || mine.some((m) => m.replace(/[^\p{L}]/gu, '').length >= 4 && !/^(hi|hello|hey|yes|ok|okay|thanks?|thank you|good (morning|afternoon|evening)|namaste)[\s.!,]*$/i.test(m));
  const q: string[] = [];
  if (!named) q.push(kind === 'buyer' ? 'Which product or service do you need, and in which specification?' : 'Which products or services do you supply?');
  if (kind === 'buyer' && !mine.some((m) => QUANTITY.test(m))) q.push('What quantity do you need?');
  if (!place(all)) q.push(kind === 'buyer' ? 'To which city and country should it be delivered?' : 'In which city and country are you based?');
  return q;
}

/** A draft for the reader to check and send. It always offers a person. */
export function whatsappQuestionDraft(missing: string[]): string | null {
  if (!missing.length) return null;
  return `Thank you for writing to BuySense.\n\nTo continue, please tell us:\n${missing.map((m, i) => `${i + 1}. ${m}`).join('\n')}\n\nIf you prefer to talk to a person, say so here or write to info@buysense.online.\n\nTeam BuySense`;
}

/** We answer a new message within 2 hours, and look again 2 days after our own last message. */
export const WHATSAPP_ANSWER_MS = 2 * 60 * 60 * 1000;
export const WHATSAPP_CHASE_MS = 48 * 60 * 60 * 1000;
export const WHATSAPP_TEAM: Record<'buyer' | 'supplier', string> = { buyer: 'Buyer team', supplier: 'Supplier team' };
