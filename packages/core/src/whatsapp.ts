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
