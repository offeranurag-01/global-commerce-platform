/**
 * Rule-based restricted-product screen (S28, S9.5). Not legal advice and not a substitute
 * for review: anything it flags goes to `needs_review` for a human decision, and the
 * result is recorded on the product as a keyword screen so nobody mistakes it for a legal check.
 */
import { normaliseText } from './dedupe.js';

export const RESTRICTED_TERMS: Record<string, string[]> = {
  weapons: ['firearm', 'handgun', 'pistol', 'rifle', 'shotgun', 'ammunition', 'ammo', 'gun parts', 'silencer', 'suppressor', 'switchblade', 'brass knuckles', 'stun gun', 'taser', 'pepper spray'],
  drugs: ['cannabis', 'marijuana', 'thc', 'kratom', 'psilocybin', 'cbd', 'drug paraphernalia', 'bong'],
  prescription: ['prescription', 'rx only', 'antibiotic', 'steroid', 'sildenafil', 'tadalafil', 'opioid'],
  tobacco_vape: ['cigarette', 'cigar', 'tobacco', 'vape', 'e liquid', 'e cigarette', 'nicotine'],
  // v2 (14 Dec 2026): bare 'beer', 'rum' and 'gin' matched mugs, glasses and colours; only the drinks themselves are flagged.
  alcohol: ['whisky', 'whiskey', 'vodka', 'wine bottle', 'craft beer', 'beer pack', 'liquor', 'dark rum', 'white rum', 'rum bottle', 'gin bottle', 'london dry gin'],
  adult: ['adult toy', 'sex toy', 'xxx', 'erotic'],
  // v3 (25 Dec 2026): needling tools are regulated as medical devices in many countries.
  medical_device: ['microneedle', 'microneedles', 'micro needle', 'microneedling', 'micro needling', 'derma roller', 'dermaroller', 'derma pen'],
  counterfeit: ['famous brand', 'replica', 'counterfeit', 'fake designer', 'first copy', 'master copy', 'aaa quality'],
  hazardous: ['explosive', 'fireworks', 'firecracker', 'flammable gas', 'lithium battery bulk'],
  // v2: 'ivory' alone is a colour in fashion and home feeds (14 Dec 2026: 100+ false positives); flag real ivory only.
  wildlife: ['elephant ivory', 'real ivory', 'ivory tusk', 'carved ivory', 'rhino horn', 'tiger skin', 'shark fin'],
  gambling: ['casino chips real money', 'betting'],
  surveillance: ['spy camera hidden', 'gps tracker covert', 'phone tapping'],
};

export const SCREEN_VERSION = 'keyword screen v3 (not a legal review)';

export interface ScreenResult { flagged: boolean; categories: string[]; terms: string[] }

export function screenProduct(...texts: (string | null | undefined)[]): ScreenResult {
  const hay = ` ${normaliseText(texts.filter(Boolean).join(' '))} `;
  const cats: string[] = [], terms: string[] = [];
  for (const [cat, list] of Object.entries(RESTRICTED_TERMS))
    for (const t of list) {
      const n = normaliseText(t);
      if (n && hay.includes(` ${n} `)) { if (!cats.includes(cat)) cats.push(cat); terms.push(t); }
    }
  return { flagged: cats.length > 0, categories: cats, terms };
}
