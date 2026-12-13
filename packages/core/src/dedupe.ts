/**
 * Duplicate detection (S5.4, S8.3, AC4, AC10). The same product sold by several
 * merchants becomes ONE canonical product with several offers.
 *
 * Match order: GTIN (EAN/UPC/ISBN normalised to 14 digits) → brand+MPN →
 * fuzzy title fingerprint within the same brand (flagged for review, not merged
 * automatically, because fuzzy matches can be wrong).
 */

export function normaliseGtin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(digits.length)) return null;
  const padded = digits.padStart(14, '0');
  return gtinCheckDigitValid(padded) ? padded : null;
}

export function gtinCheckDigitValid(gtin14: string): boolean {
  if (!/^\d{14}$/.test(gtin14)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(gtin14[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(gtin14[13]);
}

export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOP = new Set(['the', 'a', 'an', 'and', 'for', 'with', 'of', 'new', 'by', 'in', 'to']);

export function titleTokens(title: string): Set<string> {
  return new Set(
    normaliseText(title)
      .split(' ')
      .filter((t) => t && !STOP.has(t)),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export interface DedupeCandidate {
  gtin?: string | null;
  brand?: string | null;
  mpn?: string | null;
  title: string;
}

/** Deterministic key used for the unique index on `products.canonical_key`. */
export function canonicalKey(p: DedupeCandidate): string | null {
  const g = normaliseGtin(p.gtin);
  if (g) return `gtin:${g}`;
  if (p.brand && p.mpn) return `mpn:${normaliseText(p.brand)}:${normaliseText(p.mpn).replace(/ /g, '')}`;
  return null;
}

export type MatchResult = { kind: 'exact'; key: string } | { kind: 'probable'; similarity: number } | { kind: 'none' };

export function compareProducts(a: DedupeCandidate, b: DedupeCandidate, threshold = 0.85): MatchResult {
  const ka = canonicalKey(a);
  const kb = canonicalKey(b);
  if (ka && kb) return ka === kb ? { kind: 'exact', key: ka } : { kind: 'none' };
  if (a.brand && b.brand && normaliseText(a.brand) !== normaliseText(b.brand)) return { kind: 'none' };
  const sim = jaccard(titleTokens(a.title), titleTokens(b.title));
  return sim >= threshold ? { kind: 'probable', similarity: sim } : { kind: 'none' };
}
