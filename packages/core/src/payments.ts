/**
 * Payment provider routing (S15 + owner decision 13 Dec 2026):
 *  - Buyers outside India → PayPal (an Indian PayPal account cannot take payments from buyers
 *    in India: PayPal closed its domestic India service in 2021).
 *  - Buyers in India → BillDesk, once the owner's BillDesk merchant account is approved,
 *    credentials are set and BILLDESK_ENABLED=true. Until then India gets affiliate offers only.
 * Returns null with a reason instead of pretending a checkout exists (HR.1).
 * Live money needs a second explicit switch per provider (AC24).
 */
import type { Flags } from './flags.js';

export type PaymentProvider = 'paypal' | 'billdesk';
export interface PaymentRoute {
  provider: PaymentProvider | null;
  mode: 'sandbox' | 'live' | null;
  reason: string;
}

const has = (env: Record<string, string | undefined>, ...keys: string[]) => keys.every((k) => !!env[k]?.trim());

export function selectPaymentProvider(buyerCountry: string, flags: Flags, env: Record<string, string | undefined>): PaymentRoute {
  const country = buyerCountry.trim().toUpperCase();
  if (country === 'IN') {
    if (!flags.BILLDESK_ENABLED) return { provider: null, mode: null, reason: 'Checkout for buyers in India awaits BillDesk approval (BILLDESK_ENABLED is off); PayPal cannot charge buyers in India' };
    if (!has(env, 'BILLDESK_MERCHANT_ID', 'BILLDESK_CLIENT_ID', 'BILLDESK_SECRET'))
      return { provider: null, mode: null, reason: 'BillDesk credentials not configured' };
    const live = env.BILLDESK_ENV === 'live';
    return { provider: 'billdesk', mode: live ? 'live' : 'sandbox', reason: live ? 'BillDesk live' : 'BillDesk UAT (test) environment' };
  }
  if (!has(env, 'PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET')) return { provider: null, mode: null, reason: 'PayPal credentials not configured' };
  const live = env.PAYPAL_ENV === 'live' && flags.PAYPAL_LIVE_ENABLED;
  return { provider: 'paypal', mode: live ? 'live' : 'sandbox', reason: live ? 'PayPal live' : 'PayPal sandbox (live needs PAYPAL_ENV=live and PAYPAL_LIVE_ENABLED=true)' };
}
