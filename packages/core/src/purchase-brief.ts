/**
 * Free purchasing assistant for businesses (owner 25 Dec 2026: "Give every business a free AI purchasing assistant").
 * Turns "what we need to buy" into the fields of a quote request and says what is still missing. Plain rules read the text
 * on their own, so the assistant keeps working when the daily AI limit is used up; when AI reads it, its answer goes
 * through normaliseBrief(), which drops any number the buyer did not write. Nothing here prices, orders or names a supplier.
 */
import { REQUEST_UNITS, type RequestUnit } from './request-units.js';
import { WORLD_COUNTRIES, isCountryCode } from './world-countries.js';

export interface PurchaseBrief {
  product: string; quantity: number | null; unit: RequestUnit | null;
  maxUnitPrice: number | null; currency: string | null;
  country: string | null; city: string | null; neededBy: string | null;
  /** Specification lines, only from the buyer's words. */
  specs: string[];
  /** Up to 3 questions about this product that a supplier would ask. */
  questions: string[];
}
export type MissingField = 'quantity' | 'country' | 'neededBy';
export const MISSING_LABEL: Record<MissingField, string> = { quantity: 'how many you need', country: 'the delivery country', neededBy: 'the date you need it by' };

const UNIT_WORDS: [RegExp, RequestUnit][] = [
  [/^(?:kg|kgs|kilos?|kilograms?)$/, 'kg'], [/^(?:tonnes?|tons?|mt)$/, 'tonnes'], [/^(?:litres?|liters?|ltrs?)$/, 'litres'],
  [/^(?:sqm|sq\.? ?m(?:etres?|eters?)?|square met(?:re|er)s?)$/, 'square metres'], [/^(?:met(?:re|er)s?|mtrs?)$/, 'metres'], [/^pairs?$/, 'pairs'], [/^sets?$/, 'sets'],
  [/^(?:cartons?|boxes|cases)$/, 'cartons'], [/^(?:containers?|fcl)$/, 'containers'], [/^(?:pieces?|pcs|units?|nos)$/, 'pieces'],
];
const UNIT_RE = 'kgs?|kilos?|kilograms?|tonnes?|tons?|mt|litres?|liters?|ltrs?|sqm|sq\\.? ?m(?:etres?|eters?)?|square met(?:re|er)s?|met(?:re|er)s?|mtrs?|pairs?|sets?|cartons?|boxes|cases|containers?|fcl|pieces?|pcs|units?|nos';
const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
const CURRENCY: Record<string, string> = { $: 'USD', usd: 'USD', '₹': 'INR', rs: 'INR', inr: 'INR', '£': 'GBP', gbp: 'GBP', '€': 'EUR', eur: 'EUR', aed: 'AED', cad: 'CAD', aud: 'AUD', sgd: 'SGD' };
const CUR_RE = '[$₹£€]|usd|inr|rs\\.?|gbp|eur|aed|cad|aud|sgd';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const ALIASES: [string, string][] = [['UK', 'GB'], ['England', 'GB'], ['Scotland', 'GB'], ['USA', 'US'], ['U.S.', 'US'], ['America', 'US'], ['UAE', 'AE'], ['KSA', 'SA'], ['Turkey', 'TR'], ['Ivory Coast', 'CI'],
  ['Dubai', 'AE'], ['Abu Dhabi', 'AE'], ['Sharjah', 'AE'], ['Riyadh', 'SA'], ['Jeddah', 'SA'], ['Dammam', 'SA'], ['Doha', 'QA'], ['Muscat', 'OM'], ['Nairobi', 'KE'], ['Mombasa', 'KE'], ['Lagos', 'NG'], ['Accra', 'GH'],
  ['Mumbai', 'IN'], ['Delhi', 'IN'], ['New Delhi', 'IN'], ['Bengaluru', 'IN'], ['Bangalore', 'IN'], ['Chennai', 'IN'], ['Kolkata', 'IN'], ['Hyderabad', 'IN'], ['Pune', 'IN'], ['Ahmedabad', 'IN'], ['Lucknow', 'IN'],
  ['London', 'GB'], ['Manchester', 'GB'], ['Toronto', 'CA'], ['Vancouver', 'CA'], ['Sydney', 'AU'], ['Melbourne', 'AU'], ['New York', 'US'], ['Los Angeles', 'US'], ['Houston', 'US'], ['Chicago', 'US'], ['Dhaka', 'BD'], ['Colombo', 'LK'], ['Kathmandu', 'NP'], ['Kuala Lumpur', 'MY'], ['Manila', 'PH'], ['Johannesburg', 'ZA']];
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLACES: { re: RegExp; code: string; name: string; city: boolean }[] = [
  ...ALIASES.map(([name, code], i) => ({ name, code, city: i >= 10 })), ...WORLD_COUNTRIES.map(([code, name]) => ({ name, code, city: false })),
].map((p) => ({ ...p, re: new RegExp(`\\b(?:to|in|for|at|deliver(?:y|ed)?:?|destination:?)\\s+(?:our\\s+(?:new\\s+)?\\w+\\s+in\\s+)?(?:the\\s+)?(?:[A-Z][\\w'-]+,\\s*)?${escRe(p.name)}(?![\\w-])`, 'g') }));

function findPlace(text: string): { country: string | null; city: string | null } {
  let city: string | null = null; const found: { code: string; at: number }[] = [];
  for (const p of PLACES) for (const m of text.matchAll(p.re)) {
    if (/\b(?:made|produced|manufactured|based|grown)\s*$/i.test(text.slice(0, m.index))) continue; // where it comes from, not where it goes
    found.push({ code: p.code, at: m.index }); if (p.city) city = p.name;
  }
  if (!found.length) return { country: null, city: null };
  // Two different destinations: ask, don't choose.
  return new Set(found.map((f) => f.code)).size === 1 ? { country: found[0]!.code, city } : { country: null, city: null };
}

const iso = (y: number, m: number, d: number): string | null => {
  const t = new Date(Date.UTC(y, m, d)); return t.getUTCMonth() === m && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
};
/** Only a full date counts (a day and a month, or an ISO date). "In February" stays a question. */
function findDate(text: string, today: Date): string | null {
  const now = today.toISOString().slice(0, 10);
  const full = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (full) { const d = iso(+full[1]!, +full[2]! - 1, +full[3]!); return d && d >= now ? d : null; }
  const a = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})\\b(?:,?\\s+(20\\d{2}))?`, 'i'));
  const b = a ? null : text.match(new RegExp(`\\b(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d{2}))?`, 'i'));
  const m = a ? { d: +a[1]!, mo: a[2]!, y: a[3] } : b ? { d: +b[2]!, mo: b[1]!, y: b[3] } : null;
  if (!m) return null;
  const mo = MONTHS.indexOf(m.mo.slice(0, 3).toLowerCase());
  if (m.y) { const d = iso(+m.y, mo, m.d); return d && d >= now ? d : null; }
  const y = today.getUTCFullYear(); const d = iso(y, mo, m.d);
  return d && d >= now ? d : iso(y + 1, mo, m.d);
}

const toNum = (s: string) => Number(s.replace(/,/g, ''));
/** Whole numbers only (the request form's rule). 2.5 tonnes becomes 2,500 kg; other fractions are asked about. */
function whole(n: number, unit: RequestUnit | null): { quantity: number; unit: RequestUnit | null } | null {
  if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) return null;
  if (Number.isInteger(n)) return { quantity: n, unit };
  if (unit === 'tonnes' && Number.isInteger(Math.round(n * 1e6) / 1e3)) return { quantity: Math.round(n * 1000), unit: 'kg' };
  return null;
}
/** A number is a quantity when a trade unit follows it, or when it directly follows "need", "buy", "order" or starts the text. */
function findQuantity(text: string): { quantity: number; unit: RequestUnit | null; match: string } | null {
  const withUnit = new RegExp(`(?<![\\w.,$₹£€])(${NUM})\\s*(${UNIT_RE})\\b(?!\\s*(?:per|each|/)\\b)`, 'gi');
  for (const m of text.matchAll(withUnit)) {
    const before = text.slice(0, m.index).toLowerCase();
    if (/(?:\bper|\/|\bof|\bin|each|under|below|max|usd|inr|rs\.?|[$₹£€])\s*$/.test(before)) continue; // "bags of 25 kg", "in 5 litres packs": a pack size
    if (/^(?:piece|pair|set)$/i.test(m[2]!) && /^[\s-]+(?!of\b|needed\b|required\b|to\b|for\b|by\b)[a-z]/i.test(text.slice(m.index + m[0].length))) continue; // "1000 piece puzzle": what it is, not how many
    const unit = UNIT_WORDS.find(([re]) => re.test(m[2]!.toLowerCase()))?.[1] ?? null;
    const w = whole(toNum(m[1]!), unit); if (w) return { ...w, match: m[0] };
  }
  const bare = text.match(new RegExp(`(?:^|\\b(?:need|needs|want|require|buy|order|quote for|looking for|supply of|purchase|qty:?|quantity:?|quantity of)\\s+(?:about\\s+|around\\s+|approx\\.?\\s+)?)(${NUM})(?=\\s*(?:[a-z]|$|[,;.\\n]))(?!\\s*(?:mm|cm|inch|gsm|g|ml|w|watts?|v|volts?|kw|kva|hp|mah|ah|amps?|[mgt]b|k|%|x|piece|pack|page|count|led (?:string|fairy|strip)|star|seater?|ply|st|nd|rd|th|${MONTH_RE})\\b)`, 'i'));
  if (bare) { const w = whole(toNum(bare[1]!), null); if (w) return { ...w, match: bare[1]! }; }
  return null;
}
/** Only a price stated per unit. A total budget stays in the buyer's own words: dividing it would invent a price. */
function findUnitPrice(text: string): { price: number; currency: string } | null {
  const m = text.match(new RegExp(`(${CUR_RE})\\s*(${NUM})\\s*(?:per|/|each|a piece|apiece)`, 'i')) ?? null;
  const n = m ? null : text.match(new RegExp(`(${NUM})\\s*(${CUR_RE})\\s*(?:per|/|each|a piece|apiece)`, 'i'));
  const price = m ? toNum(m[2]!) : n ? toNum(n[1]!) : 0; const cur = (m?.[1] ?? n?.[2] ?? '').toLowerCase().replace('.', '');
  return price > 0 && CURRENCY[cur] ? { price, currency: CURRENCY[cur]! } : null;
}
function findProduct(text: string, qty: string | null): string {
  let t = text.split(/\n/)[0]!;
  if (qty) t = t.replace(qty, ' ');
  t = t.replace(/^\s*(?:hi|hello|dear \w+|good (?:morning|afternoon|evening))[,.!\s]+/i, '')
    .replace(/^\s*(?:(?:we|i|our (?:company|school|hotel|hospital|office|shop|factory))\s+(?:are|am|is|would|want|need|needs|require|requires)\s*)?(?:like to|looking for|looking to|need|want|require|to)?\s*(?:buy|order|purchase|source|a quote for|quote for|quotation for)?\s*(?:about|around|approx\.?)?\s+/i, ' ')
    .split(/\s+(?:deliver(?:y|ed)|shipped|needed by|required by|by \d|before \d|under [$₹£€\d]|max(?:imum)?\b|up to\b|budget|for our\b|for my\b|for a new\b)|[;.](?:\s|$)/i)[0]!;
  return t.replace(/^\s*of\s+/i, '').replace(/\s+/g, ' ').replace(/^[\s,:-]+|[\s,:-]+$/g, '').slice(0, 200);
}

/** Work, not goods. The first list is only ever bought by businesses; the second needs a business in the sentence. */
const TRADE_SERVICE = /\b(?:freight forward(?:ing|er)s?|customs clearance|contract manufacturing|third[- ]party inspection|housekeeping (?:services?|staff|agency|contract)|security guards?|facility management|annual maintenance|maintenance contract|cleaning contract|catering contract|payroll services?|staffing agency|manpower (?:supply|agency)|warehousing|3pl|pest control (?:contract|services?))\b/i;
const SERVICE_WORD = /\b(?:services?|contractors?|agency|agencies|consultants?|consultancy|cleaning|catering|maintenance|repairs?|installation|translation|training|audit|(?:website|web|app|logo|graphic|interior|software) (?:design|development|designer|developer)|digital marketing|seo)\b/i;
const FOR_A_BUSINESS = /\b(?:our|my|a|an|the)\s+(?:\w+\s+){0,2}(?:office|factory|hotel|company|business|warehouse|school|college|clinic|hospital|shop|store|restaurant|cafe|gym|plant|building|site|startup|firm|agency|ngo|event)s?\b/i;
const GOODS_WORD = /\b(?:products?|supplies|equipment|kits?|tools?|machines?|trolleys?|parts|manuals?|books?|uniforms?|powders?|liquids?|chemicals?|cloths?|sets?|kiosks?|mops?|chairs?|tables?|trays?|badges?|cabins?)\b/i;
export function isServiceNeed(text: string): boolean {
  if (GOODS_WORD.test(text)) return false; // "cleaning products for our hotel" are goods
  if (TRADE_SERVICE.test(text)) return true;
  return !findQuantity(text) && SERVICE_WORD.test(text) && FOR_A_BUSINESS.test(text);
}

export function readBrief(text: string, today = new Date()): PurchaseBrief {
  const t = text.slice(0, 3000); const q = findQuantity(t); const p = findUnitPrice(t); const place = findPlace(t);
  const product = findProduct(t, q?.match ?? null); const service = isServiceNeed(t) && (!q || q.unit === null);
  return { product: place.country ? product.replace(/\s+(?:to|in|for)\s+(?:the\s+)?[A-Z][^a-z]*[\w' ,.-]*$/, '') : product, quantity: q?.quantity ?? null, unit: service ? 'service' : q?.unit ?? null, maxUnitPrice: p?.price ?? null, currency: p?.currency ?? null,
    ...place, neededBy: findDate(t, today), specs: [], questions: [] };
}

/** A service has no "how many". */
export function missingFields(b: Pick<PurchaseBrief, 'quantity' | 'country' | 'neededBy'> & { unit?: RequestUnit | null }): MissingField[] {
  return (['quantity', 'country', 'neededBy'] as const).filter((k) => b[k] == null && !(k === 'quantity' && b.unit === 'service'));
}

const line = (v: unknown, n: number) => String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const lines = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => line(x, 160)).filter((x) => x.length > 2).slice(0, max) : []);
/** Every number in the text, so an AI answer can be held to what the buyer wrote. */
const numbersIn = (t: string) => new Set([...t.matchAll(new RegExp(NUM, 'g'))].map((m) => toNum(m[0])));

/** AI output held to the buyer's text: a number they did not write is dropped, and the rules' reading fills the gap. */
export function normaliseBrief(raw: Record<string, unknown>, text: string, today = new Date()): PurchaseBrief {
  const base = readBrief(text, today); const nums = numbersIn(text);
  const written = (v: unknown): number | null => (typeof v === 'number' && nums.has(v) ? v : null);
  const unit = REQUEST_UNITS.find((u) => u === raw.unit) ?? null;
  const q = written(raw.quantity) != null ? whole(raw.quantity as number, unit) : null;
  const cur = typeof raw.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency) ? raw.currency : null;
  const price = written(raw.maxUnitPrice) != null && (raw.maxUnitPrice as number) > 0 && cur ? (raw.maxUnitPrice as number) : null;
  const by = typeof raw.neededBy === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.neededBy) && raw.neededBy >= today.toISOString().slice(0, 10) && nums.has(Number(raw.neededBy.slice(8))) ? raw.neededBy : null;
  const code = typeof raw.country === 'string' && isCountryCode(raw.country) ? raw.country.toUpperCase() : null;
  const specs = lines(raw.specs, 10).filter((s) => [...numbersIn(s)].every((n) => nums.has(n)));
  return { product: line(raw.product, 200) || base.product, quantity: q?.quantity ?? base.quantity, unit: raw.unit === 'service' ? 'service' : q ? q.unit : base.unit, maxUnitPrice: price ?? base.maxUnitPrice, currency: price ? cur : base.currency,
    country: code ?? base.country, city: line(raw.city, 80) || base.city, neededBy: by ?? base.neededBy, specs, questions: lines(raw.questions, 3) };
}

/** A purchase for a business, not a shopping search: a trade-size quantity or trade words. Sends /assistant users to the right place. */
export function isBusinessNeed(text: string): boolean {
  if (/\b(?:bulk|wholesale|moq|rfq|tender|per container|fcl)\b/i.test(text)) return true;
  if (/\b(?:suppliers?|manufacturers?|exporters?|distributors?|factory|factories)\s+(?:for|of|to (?:make|supply))\b/i.test(text)) return true;
  if (/\b(?:want|need|looking|like|plan|we)\b.{0,30}\b(?:import|source)\b.{1,80}\bfrom\b/i.test(text)) return true;
  if (/\b(?:a|one|two|three|four|five|six|ten|full)\s+(?:(?:20|40)\s?(?:ft|feet)\s+)?(?:containers?|tonnes?|truckloads?)\s+(?:loads?\s+)?of\b/i.test(text)) return true;
  if (isServiceNeed(text)) return true;
  const q = findQuantity(text); if (!q) return false;
  if (q.unit === null && /^\s*20[2-3]\d\b/.test(text)) return false; // "2026 calendar": a year
  return q.unit === 'tonnes' || q.unit === 'containers' || (q.unit === 'cartons' && q.quantity >= 5) || (q.unit === 'pieces' || q.unit === null || q.unit === 'pairs' || q.unit === 'sets' ? q.quantity >= 20 : q.quantity >= 50);
}
