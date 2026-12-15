import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { referralTerms, marginHeadroom, friendDiscount, floorMoney, type DiscountLine, type ReferralTerms } from '@gacp/core';

/** A38 referral reward and vouchers. See packages/core/src/referral.ts for the margin rules. */
export async function loadReferralTerms(db: pg.Pool | pg.PoolClient): Promise<ReferralTerms> {
  return referralTerms((await db.query(`SELECT value FROM system_settings WHERE key='referral_terms'`)).rows[0]?.value);
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode(len = 8): string { const b = randomBytes(len); return Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join(''); }
export const CODE_RE = /^[A-Z0-9]{6,12}$/;

/** The referral code of an email, created on first use. */
export async function ensureReferralCode(db: pg.Pool, email: string): Promise<{ code: string; lastSentAt: Date | null }> {
  const found = (await db.query(`SELECT code, last_sent_at FROM referral_codes WHERE email=$1`, [email])).rows[0];
  if (found) return { code: found.code, lastSentAt: found.last_sent_at };
  for (let i = 0; i < 5; i++) {
    const r = await db.query(`INSERT INTO referral_codes (code, email) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING code`, [newCode(), email]);
    if (r.rowCount) return { code: r.rows[0].code, lastSentAt: null };
    const again = (await db.query(`SELECT code, last_sent_at FROM referral_codes WHERE email=$1`, [email])).rows[0];
    if (again) return { code: again.code, lastSentAt: again.last_sent_at };
  }
  throw new Error('could not create a referral code');
}

export interface DiscountResult { discount: number; referralDiscount: number; voucherDiscount: number; referralCode: string | null; voucherCode: string | null; notes: string[] }
/**
 * Discount for a new direct-sale order. Friend discount: valid code of ANOTHER person, and the buyer's email has
 * no paid order yet. Voucher: active, not expired, same email, same currency. Both together never exceed the
 * order's margin headroom.
 */
export async function computeOrderDiscount(db: pg.Pool, o: { email: string; currency: string; usdToOrder: number | null; subtotal: number; lines: DiscountLine[]; referralCode?: string | null; voucherCode?: string | null; minorUnits?: number; now?: Date }): Promise<DiscountResult> {
  const mu = o.minorUnits ?? 2; const notes: string[] = [];
  let room = floorMoney(marginHeadroom(o.lines), mu);
  let referralDiscount = 0, voucherDiscount = 0; let referralCode: string | null = null; let voucherCode: string | null = null;
  const t = await loadReferralTerms(db);
  const ref = o.referralCode?.trim().toUpperCase();
  if (ref) {
    const c = CODE_RE.test(ref) ? (await db.query(`SELECT code, email FROM referral_codes WHERE code=$1`, [ref])).rows[0] : null;
    const paidBefore = Number((await db.query(`SELECT count(*) n FROM orders WHERE email=$1 AND paid_at IS NOT NULL`, [o.email])).rows[0].n);
    if (!t.enabled) notes.push('The referral programme is paused.');
    else if (!c) notes.push('That referral code was not found.');
    else if (String(c.email).toLowerCase() === o.email.toLowerCase()) notes.push('You can’t use your own referral code.');
    else if (paidBefore > 0) notes.push('The referral discount is for a first order only.');
    else if (o.usdToOrder == null) notes.push('Referral discount unavailable in this currency.');
    else {
      const d = friendDiscount(o.subtotal, room, t, o.usdToOrder, mu);
      if (d > 0) { referralDiscount = d; room = floorMoney(room - d, mu); referralCode = c.code; }
      else notes.push('This item is already at its lowest price, so no referral discount applies.');
    }
  }
  const vc = o.voucherCode?.trim().toUpperCase();
  if (vc) {
    const v = CODE_RE.test(vc) ? (await db.query(`SELECT code, email, amount::float amount, currency_code, status, expires_at FROM vouchers WHERE code=$1`, [vc])).rows[0] : null;
    if (!v || String(v.email).toLowerCase() !== o.email.toLowerCase()) notes.push('That voucher was not found for this email.');
    else if (v.status !== 'active' || new Date(v.expires_at) <= (o.now ?? new Date()) || v.amount <= 0) notes.push('That voucher has been used or has expired.');
    else if (v.currency_code !== o.currency) notes.push(`That voucher is in ${v.currency_code}.`);
    else {
      const d = floorMoney(Math.min(v.amount, room), mu);
      if (d > 0) { voucherDiscount = d; voucherCode = v.code; }
      else notes.push('This item is already at its lowest price, so the voucher can’t be used on it.');
    }
  }
  return { discount: floorMoney(referralDiscount + voucherDiscount, mu), referralDiscount, voucherDiscount, referralCode, voucherCode, notes };
}

/** After a verified payment: spend the voucher and start the referrer's 30-day wait. Idempotent. */
export async function referralOnPaid(db: pg.Pool, orderId: string): Promise<void> {
  const o = (await db.query(`SELECT id, voucher_discount::float voucher_discount, referral_code, voucher_code FROM orders WHERE id=$1 AND paid_at IS NOT NULL`, [orderId])).rows[0];
  if (!o) return;
  if (o.referral_code) {
    await db.query(`INSERT INTO referral_rewards (order_id, code, referrer_email) SELECT $1, code, email FROM referral_codes WHERE code=$2 ON CONFLICT (order_id) DO NOTHING`, [o.id, o.referral_code]);
  }
  if (o.voucher_code && o.voucher_discount > 0) {
    // used_order_id makes this idempotent (webhook and capture response can both arrive).
    await db.query(`UPDATE vouchers SET amount=greatest(0, amount-$2), used_order_id=$3, status=CASE WHEN amount-$2 <= 0.005 THEN 'used' ELSE status END
      WHERE code=$1 AND used_order_id IS DISTINCT FROM $3`, [o.voucher_code, o.voucher_discount, o.id]);
  }
}
