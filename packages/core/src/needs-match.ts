/**
 * Buyer needs and supplier matching on the site (owner 28 Dec 2026, 7:17 PM IST: "First put all agents at website and
 * hold project agents"). A need is complete when item, spec, quantity, place and date are all known. Matching is plain
 * word overlap between the need and what a supplier in our own book says it makes, with the country rules applied:
 * no AI, no outside data, so it costs nothing per run and gives the same answer every time.
 */
import { OUTREACH_NEVER } from './outreach-countries.js';
import { TRADE_SECTORS, excludedTrade } from './trade-sectors.js';

const STOP = new Set(('and the for with from into per all any one two three four five six ten our your their this that these those '
  + 'are was were has have had not but nor can will may must should would about over under above below such other others '
  + 'item items supply supplies supplier suppliers product products service services goods equipment materials material '
  + 'type types various related etc incl including new used set sets kit kits unit units piece pieces pcs nos qty quantity '
  + 'per year month day week lot lots order orders tender tenders request requests rfq rfp rfqs bid bids contract contracts '
  + 'need needs required requirement requirements provision procurement purchase buying buy sale sell general misc '
  + 'paper papers document documents bid detail details spec specs grade grades design work works installed installation '
  + 'supplied contractor contractors list lists vendor vendors part parts system systems agreement year years heavy duty quality standard').split(' '));

/** Lower-case meaningful words: letters and digits, 3+ characters, stop words dropped, a plural "s" removed. */
export function needWords(text: string | null | undefined): string[] {
  const out = new Set<string>();
  for (const raw of String(text ?? '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ')) {
    if (raw.length < 3 || /^\d+$/.test(raw)) continue;
    const w = raw.length > 4 && raw.endsWith('ies') ? `${raw.slice(0, -3)}y` : raw.length > 3 && raw.endsWith('s') && !raw.endsWith('ss') ? raw.slice(0, -1) : raw;
    if (!STOP.has(w) && !STOP.has(raw)) out.add(w);
  }
  return [...out];
}

const SECTOR_WORDS = TRADE_SECTORS.map((s) => ({ sector: s, words: new Set(needWords(s)) }));

/** The trade sector whose name shares the most words with the text; null when none does. */
export function tradeOfText(text: string | null | undefined): string | null {
  const words = needWords(text);
  let best: { sector: string; n: number } | null = null;
  for (const s of SECTOR_WORDS) {
    const n = words.filter((w) => s.words.has(w)).length;
    if (n > 0 && (!best || n > best.n)) best = { sector: s.sector, n };
  }
  return best?.sector ?? null;
}

const UNKNOWN = /^(|-|—|n\/?a|none|unknown|not known|not given|not stated( yet)?|tbc|tbd|to be confirmed|\?+)$/i;
/** "In the bid paper", "Specs are in the document we asked for", "Tender paper not published yet": the detail is elsewhere. */
const ELSEWHERE = /^(in|see) (the )?(bid |tender |rfq |technical )?(paper|papers|document|documents|notice|file)s?\b|\b(not published|asked for|to follow|on request|not (yet )?(known|given|stated))\b/i;
/** True when the field says something real (not blank, "Unknown", "TBC", "In the bid paper" and the like). */
export const known = (v: string | null | undefined): boolean => { const t = String(v ?? '').trim(); return !UNKNOWN.test(t) && !ELSEWHERE.test(t); };

export interface NeedFields { item: string | null; spec: string | null; quantity: string | null; place: string | null; date: string | null }
export type NeedField = keyof NeedFields;
/** Which of the five fields are still missing; a need is complete when this is empty. */
export function needMissingFields(n: NeedFields): NeedField[] {
  return (['item', 'spec', 'quantity', 'place', 'date'] as const).filter((k) => !known(n[k]));
}

export interface MatchNeed { item: string; spec?: string | null; trade?: string | null; country?: string | null }
export interface MatchSupplier { id: string; products: string; trade?: string | null; productGroup?: string | null; country?: string | null }
export interface SupplierMatch { id: string; score: number; words: string[]; sameCountry: boolean; reason: string }

/**
 * Up to `limit` suppliers for one need, best first. Suppliers in never-trade countries and needs in excluded trades get
 * no match. At least two shared words are needed, one from the item. Item words weigh 3, spec words 1, the same trade 2, the same country 1 (a local maker can often bid itself).
 */
export function matchSuppliers(need: MatchNeed, suppliers: MatchSupplier[], limit = 3): SupplierMatch[] {
  if (excludedTrade(`${need.item} ${need.spec ?? ''}`)) return [];
  const item = new Set(needWords(need.item));
  const spec = new Set(needWords(need.spec).filter((w) => !item.has(w)));
  const country = (need.country ?? '').toUpperCase();
  const out: SupplierMatch[] = [];
  for (const s of suppliers) {
    const sc = (s.country ?? '').toUpperCase();
    if (sc && OUTREACH_NEVER[sc]) continue;
    const have = new Set(needWords(`${s.products} ${s.productGroup ?? ''}`));
    const itemHits = [...item].filter((w) => have.has(w));
    const specHits = [...spec].filter((w) => have.has(w));
    // At least two different words in common, one of them from the item: a single shared word ("steel", "medical") is too loose.
    if (itemHits.length === 0 || itemHits.length + specHits.length < 2) continue;
    const sameTrade = Boolean(need.trade && s.trade && need.trade === s.trade);
    const sameCountry = Boolean(country && sc === country);
    const score = itemHits.length * 3 + specHits.length + (sameTrade ? 2 : 0) + (sameCountry ? 1 : 0);
    const words = [...itemHits, ...specHits];
    out.push({ id: s.id, score, words, sameCountry,
      reason: `makes ${words.slice(0, 5).join(', ')}${sameTrade ? '; same trade' : ''}${sameCountry ? '; same country as the buyer' : ''}` });
  }
  return out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}
