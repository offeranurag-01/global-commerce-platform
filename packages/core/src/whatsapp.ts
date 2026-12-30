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
