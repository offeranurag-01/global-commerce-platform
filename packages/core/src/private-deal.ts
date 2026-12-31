/**
 * Private deals go through BuySense (owner, 31 Dec 2026, 1:22 and 1:23 PM IST): neither side gets the other's name, contact or
 * website until the order is final and both have agreed to our terms. Public tenders are different: their notice is public.
 */
export const DETAILS_LATER = 'We share the details once the order is final and both sides have agreed to our terms.';
const HIDDEN = '[shared once the order is final]';

/** Takes email addresses, web addresses, phone numbers and the writer's own company name out of text the other side will read.
 *  Sizes, part numbers and dates stay: a number counts as a phone only with a leading + or a word such as "phone" before it. */
export function hideContacts(text: string, company?: string | null): string {
  let t = text
    .replace(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/gi, HIDDEN)
    .replace(/\b(https?:\/\/|www\.)[^\s<>"')]+/gi, HIDDEN)
    .replace(/\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|org|net|biz|info|online|shop|store|co\.[a-z]{2}|com\.[a-z]{2})\b(\/[^\s<>"')]*)?/gi, HIDDEN)
    .replace(/\+\d[\d\s().-]{6,}\d/g, HIDDEN)
    .replace(/\b((?:tele)?phone|tel|mobile|mob|cell|call|whatsapp|contact)(\s*(?:no|number)?\.?\s*[:=-]?\s*)\(?\d[\d\s().-]{6,}\d/gi, (_m, w: string, s: string) => `${w}${s}${HIDDEN}`);
  const name = company?.trim();
  if (name && name.length >= 4) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), HIDDEN);
  return t;
}
