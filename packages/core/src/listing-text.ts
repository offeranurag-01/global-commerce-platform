/**
 * Shopper-facing listing text (owner redesign brief, 17 Dec 2026): supplier-imported titles and descriptions are cleaned
 * deterministically before they are shown. Nothing is invented: we only remove (HTML, logistics notes, seller boilerplate,
 * repeated keywords) and re-arrange what the supplier stated, and pull "Key: value" facts out as specifications.
 */

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&times;': '×', '&deg;': '°' };

/** Text with HTML tags and common entities removed and whitespace collapsed. */
export function stripHtml(s: string): string {
  return s
    .replace(/<\s*(br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ')
    .replace(/[【\[]\s*/g, '').replace(/\s*[】\]]/g, ': ')
    .replace(/[ \t\u00a0\u3000]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

// Words suppliers stuff into titles that say nothing about the product to a shopper.
const TITLE_NOISE = /\b(dropshipping|drop shipping|hot sale|hot selling|new arrivals?|best seller|free shipping|wholesale|factory direct|cross[- ]border|amazon|ebay|aliexpress|temu|shein|in stock|2023|2024|2025)\b/gi;

/**
 * Notes a supplier writes to other resellers inside a title ("Banned From Amazon", "Prohibit Tk Sales"), with the comma before
 * them. They are about where resellers may list the item, not about the product. Shared with the Google feed titles.
 */
const MARKETPLACE = '(?:amazon|temu|tik\\s?tok|tk|ebay|walmart|shein|aliexpress|etsy|shopee|lazada|wish)';
const RESELLER_NOTE = new RegExp(`[\\s,;:(/-]*\\b(?:banned|prohibit(?:ed)?|forbidden|not allowed)\\s+(?:(?:from|on|by|platforms?|sales?|selling)\\s+){0,3}${MARKETPLACE}\\b(?:\\s+(?:sales?|platforms?))?\\)?|\\btop brand luxury\\b`, 'gi');
export const dropResellerNotes = (s: string): string => s.replace(RESELLER_NOTE, ' ').replace(/\s{2,}/g, ' ').trim();

/** Title without supplier noise, repeated words or shouting, at most ~90 characters, cut at a word boundary. */
export function cleanTitle(raw: string, maxLen = 80): string {
  let t = dropResellerNotes(stripHtml(raw).replace(/\n/g, ' ')).replace(TITLE_NOISE, ' ').replace(/[|_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // Drop a word the title already used (suppliers repeat "Mug ... Mug ... Cup"), keeping the first occurrence.
  const seen = new Set<string>();
  const words = t.split(' ').filter((w) => {
    const k = w.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');
    if (!k || k.length < 3 || /^\d/.test(k)) return true;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
  t = words.join(' ').replace(/\s+([,/-])\s*$/, '').trim();
  // ALL CAPS titles read as shouting: title-case words longer than 3 letters that are not model codes.
  if (t.length > 12 && t === t.toUpperCase()) t = t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  if (t.length > maxLen) {
    const cut = t.slice(0, maxLen + 1);
    t = cut.slice(0, Math.max(cut.lastIndexOf(' '), maxLen * 0.6)).replace(/[\s,/-]+$/, '');
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Sentences shoppers must never see: carrier/waybill notes, supplier instructions, photo disclaimers, OEM offers, image placeholders.
/**
 * Claims a supplier makes that we cannot check: quality superlatives, safety and health claims, guarantees.
 * Google's Misrepresentation policy wants listings "accurate, realistic and truthful", so these never reach a page or feed.
 * "100% cotton" is a material fact and stays; "100% new" or "100% satisfaction" is a claim and goes.
 */
export const UNPROVEN_CLAIM = /\b(high[- ]quality|top[- ]quality|premium quality|best (quality|choice|gift|seller)|100%\s*(brand\s*)?(new|quality|satisfaction|safe|safety|natural|guarantee\w*)|non[- ]?toxic|no harm|harmless|guarantee\w*|warrant(y|ies)|risk[- ]free|eco[- ]?friendly|environmentally friendly|ultraviolet|uv (rays?|protection|resistant)|anti[- ]?(bacterial|aging|ageing|radiation)|cures?|heal(s|ing)?|medical|therapeutic|whiten\w*|fat[- ]burn\w*|weight loss|lose weight|perfect (gift|choice|for)|unique design|stylish and beautiful)\b/i;

/** True when a title or text carries a claim we cannot prove (used to keep such items out of the shopping feed). */
export const hasUnprovenClaim = (s: string | null | undefined) => !!s && UNPROVEN_CLAIM.test(s);

const DROP_SENTENCE = [
  /waybill|logistics|self-pickup|carriers? that support|tracking number|shipping (method|time|fee)|ship(ped|s)? within|warehouse|customs/i,
  /\b(OEM|ODM|wholesale|dropship\w*)\b|welcome to (ask|question|contact)|contact us|feel free to|leave (us )?a message/i,
  /(light|screen|monitor) (and|&) (screen|display|monitor)?.*differen|colou?r (may|might) (be )?(slightly )?differ|manual measurement|allow \d.*(error|deviation)|1-3 ?cm/i,
  /^product image:?$|^(package|packing) (size|weight)|100% brand new|high quality\.?$|^note:?$/i,  // Supplier claims we cannot prove (Merchant Center "Misrepresentation", 25 Dec 2026): the whole sentence is dropped.
  UNPROVEN_CLAIM,
];
// Generic "Key: value" pairs that are headings rather than facts, and facts shoppers do not need.
const HEADING_KEYS = /^(specifications?|product information|product info|overview|features?|description|product description|details|note|notes|packing|package)$/i;
const SKIP_FACT = /^(package size|gross weight|product image|movement brand|table bottom type|crown type|category|craft|hardness|model|brand|item type|origin|certification|feature)$/i;

export interface CleanListing { paragraphs: string[]; bullets: string[]; facts: { key: string; value: string }[] }

/** Finds "Key: value" pairs. A key is the shortest run of up to 4 words before a colon that starts with a capital letter. */
function splitFacts(text: string): { prose: string; pairs: { key: string; value: string }[] } {
  const colon = /[:：]/g; const hits: { keyStart: number; key: string; valueStart: number }[] = [];
  for (const m of text.matchAll(colon)) {
    const before = text.slice(Math.max(0, m.index! - 60), m.index!);
    const words = before.split(/\s+/).filter(Boolean); if (!words.length) continue;
    const isWord = (w: string) => /^[A-Za-z][A-Za-z/'()-]*$/.test(w);
    const isCap = (w: string) => (isWord(w) && /^[A-Z][a-z]/.test(w)) || /^[A-Z][A-Za-z]*\/[A-Za-z]+$/.test(w);
    let key: string | null = null;
    const last = words[words.length - 1]!;
    if (!isWord(last) || last.length < 2) continue;
    if (isCap(last)) {
      // Title-style key ("Package Content", "Packing List"): extend left over capitalised words.
      let n = 1; while (n < 4 && n < words.length - 1 && isCap(words[words.length - 1 - n]!) && !/[:：]$/.test(words[words.length - 2 - n]!)) n++;
      key = words.slice(-n).join(' ');
    } else {
      // Sentence-style key ("Movement brand", "Number of shoulder straps"): back to the nearest capitalised word.
      for (let n = 2; n <= Math.min(5, words.length); n++) {
        const cand = words.slice(-n);
        if (!cand.every(isWord)) break;
        if (isCap(cand[0]!) || /^[A-Z]{2,}$/.test(cand[0]!) === false && /^[A-Z]/.test(cand[0]!)) { key = cand.join(' '); break; }
      }
    }
    if (!key) continue;
    hits.push({ keyStart: m.index! - (before.length - before.lastIndexOf(key)), key, valueStart: m.index! + 1 });
  }
  const pairs: { key: string; value: string }[] = []; let prose = ''; let last = 0;
  hits.forEach((h, i) => {
    prose += text.slice(last, h.keyStart) + ' ';
    const end = i + 1 < hits.length ? hits[i + 1]!.keyStart : text.length;
    pairs.push({ key: h.key, value: text.slice(h.valueStart, end).trim().replace(/[.;,]+$/, '') });
    last = end;
  });
  prose += text.slice(last);
  return { prose, pairs };
}

/**
 * Description split into short readable paragraphs, bullet points (from "1." / "-" / "★" lists and long feature headings)
 * and specification facts. Logistics instructions, raw HTML, seller boilerplate and repeated sentences are removed.
 */
export function cleanDescription(raw: string | null | undefined): CleanListing {
  const out: CleanListing = { paragraphs: [], bullets: [], facts: [] };
  if (!raw) return out;
  const text = stripHtml(raw).replace(/\n+/g, ' ').replace(/\b(overview|product description)\s*[:：]\s*/gi, ' ').trim();
  // Numbered / starred / dashed list items first, so "1. Perm lotion: 1 bottle" stays one bullet.
  const parts = text.split(/\s(?=(?:\d{1,2}[.)]\s|★|•|- )\s*)/);
  const prose: string[] = [];
  const addFact = (key: string, value: string) => {
    const k = key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
    if (!out.facts.some((f) => f.key === k)) out.facts.push({ key: k, value });
  };
  for (const part of parts) {
    const isItem = /^(\d{1,2}[.)]|★|•|-)\s/.test(part);
    const clean = part.replace(/^(\d{1,2}[.)]|★|•|-)\s*/, '').trim();
    if (!clean) continue;
    if (isItem && clean.length < 220) { if (keep(clean)) out.bullets.push(sentenceCase(clean.replace(/\s*\b(specifications?|product information|effect)\s*[:：]?\s*$/i, '').replace(/[.!]+$/, ''))); continue; }
    const { prose: p, pairs } = splitFacts(clean);
    prose.push(p);
    for (const { key, value } of pairs) {
      if (HEADING_KEYS.test(key) || !value) { if (value && !HEADING_KEYS.test(key)) prose.push(value); else if (value) prose.push(value); continue; }
      if (SKIP_FACT.test(key) || /^product image/i.test(value) || !keep(`${key}: ${value}`)) continue;
      // A long value is a feature paragraph under a heading ("Large Capacity: The ultra-thin design ..."): keep it as a bullet.
      if (value.split(' ').length > 10 || /[.!?]\s+[A-Z]/.test(value)) out.bullets.push(sentenceCase(`${key}: ${value.replace(/[.!]+$/, '')}`));
      else addFact(key, value);
    }
  }
  const seen = new Set<string>();
  const sentences = prose.join(' ').replace(/\s*([.!?])\s*(?=[A-Z])/g, '$1\n').split('\n')
    .map((s) => s.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/([,.])(?=[A-Za-z])/g, '$1 ').replace(/!{2,}/g, '!').trim())
    .filter((s) => s.split(' ').length > 2 && keep(s) && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
    .map(sentenceCase);
  for (let i = 0; i < sentences.length; i += 3) out.paragraphs.push(sentences.slice(i, i + 3).join(' '));
  out.bullets = [...new Set(out.bullets)].filter((b) => b.split(' ').length > 1).slice(0, 10);
  out.facts = out.facts.slice(0, 14);
  return out;
}

function keep(s: string) { return !DROP_SENTENCE.some((r) => r.test(s)); }
/** "Made From High-quality Materials, This Electronic Candle..." → normal sentence case, keeping acronyms and model codes. */
function sentenceCase(s: string) {
  if (s.length > 12 && s === s.toUpperCase()) s = s.toLowerCase();
  const words = s.split(' ');
  const capitalised = words.filter((w) => /^[A-Z][a-z]/.test(w)).length;
  if (words.length >= 6 && capitalised / words.length > 0.6) {
    s = words.map((w, i) => (i > 0 && /^(A|[A-Z][a-z]+[,.]?)$/.test(w) ? w.toLowerCase() : w)).join(' ');
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Plain description for a shopping feed: the cleaned prose and feature bullets, never the raw supplier text, with claims
 * removed (see UNPROVEN_CLAIM). Falls back to the stated facts, then to the title. Max 4,900 characters.
 */
export function feedDescription(raw: string | null | undefined, title: string, max = 4900): string {
  const c = cleanDescription(raw);
  let text = [...c.paragraphs, ...c.bullets.map((b) => `${b.replace(/[.!]+$/, '')}.`)].join(' ');
  if (!text) text = c.facts.map((f) => `${f.key}: ${f.value}`).join('; ');
  if (!text) text = title;
  return text.length > max ? text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : text;
}

/** Short plain-text summary for meta descriptions and cards (first clean paragraph, ≤ 155 chars). */
export function listingSummary(raw: string | null | undefined, max = 155): string {
  const c = cleanDescription(raw);
  const first = c.paragraphs[0] ?? c.bullets[0] ?? '';
  return first.length > max ? first.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : first;
}

// ---- Search matching -------------------------------------------------------------------------------------------------

/** Shopper words → the words suppliers use. Both directions are searched. Lower-case, singular. */
export const SEARCH_SYNONYMS: Record<string, string[]> = {
  sofa: ['couch'], couch: ['sofa'], tv: ['television'], television: ['tv'], phone: ['mobile', 'smartphone'], mobile: ['phone'], cellphone: ['phone', 'mobile'],
  earbud: ['earphone', 'headphone'], earphone: ['earbud', 'headphone'], headphone: ['headset', 'earphone'], headset: ['headphone'],
  laptop: ['notebook'], notebook: ['laptop'], charger: ['charging', 'adapter'], powerbank: ['power'], cup: ['mug', 'tumbler'], mug: ['cup'], tumbler: ['cup', 'mug'],
  bag: ['handbag', 'tote', 'backpack'], purse: ['handbag', 'wallet'], wallet: ['cardholder', 'purse'], handbag: ['bag', 'purse'], watch: ['wristwatch'],
  lamp: ['light'], light: ['lamp', 'led'], candle: ['candles'], curtain: ['drape'], drape: ['curtain'], rug: ['carpet', 'mat'], carpet: ['rug'],
  sneaker: ['shoe', 'trainer'], trainer: ['sneaker', 'shoe'], shoe: ['sneaker'], jumper: ['sweater'], sweater: ['jumper', 'pullover'], hoodie: ['sweatshirt'],
  makeup: ['cosmetic'], cosmetic: ['makeup'], lipstick: ['lip'], eyelash: ['lash'], lash: ['eyelash'], brow: ['eyebrow'], eyebrow: ['brow'],
  dog: ['pet', 'puppy'], cat: ['pet', 'kitten'], puppy: ['dog'], kitten: ['cat'], car: ['vehicle', 'automotive'], vehicle: ['car'],
  desk: ['table', 'office'], chair: ['seat'], gift: ['present'], present: ['gift'], dad: ['father'], father: ['dad'], mom: ['mother'], mum: ['mother'], mother: ['mom'],
  earbuds: ['earbud'], airpod: ['earbud', 'earphone'], kid: ['child', 'children'], child: ['kid'], baby: ['infant'],
  fridge: ['refrigerator'], refrigerator: ['fridge'], vacuum: ['cleaner'], hoover: ['vacuum'], speaker: ['bluetooth', 'audio'], cable: ['cord', 'wire'],
};

/** Words in a shopper query, singular, with stop-words removed (≤ 8). */
export function queryWords(q: string): string[] {
  return q.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length > 1 && !/^(the|and|for|with|a|an|of|in|on|to|my|me|i|need|want|best|cheap|buy|under|below|new|her|him|his|she|he|them|someone|good|nice|some)$/.test(w))
    .map((w) => (w.length > 3 && w.endsWith('es') && /(ches|shes|xes|sses)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .slice(0, 8);
}

/**
 * Postgres to_tsquery('simple', …) text: every word (or one of its synonyms, prefix-matched) must appear ("all"),
 * or any of them may appear ("any", the fallback when nothing matches all words). Only [a-z0-9] reach the query.
 */
export function buildTsQuery(q: string, mode: 'all' | 'any' = 'all'): string {
  const groups = queryWords(q).map((w) => [...new Set([w, ...(SEARCH_SYNONYMS[w] ?? [])])].map((x) => `${x}:*`));
  if (!groups.length) return '';
  return mode === 'all' ? groups.map((g) => (g.length > 1 ? `(${g.join(' | ')})` : g[0])).join(' & ') : groups.flat().join(' | ');
}
