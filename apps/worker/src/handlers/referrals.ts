/**
 * A38 Referral Management (owner decision 15 Dec 2026). Deterministic code, no LLM, no payment authority:
 * it only issues store vouchers, and every voucher is later capped by the margin headroom at checkout.
 * A referral earns a voucher when the friend's order is paid, at least holdDays (30) old, and not refunded,
 * cancelled or disputed. Refunded/cancelled/disputed orders void the reward.
 */
import { loadReferralTerms, matureAffiliateSales, newCode, sendMail } from '@gacp/db';
import { CURRENCY_MINOR_UNITS, referrerReward } from '@gacp/core';
import type { AgentHandler } from '../context.js';

const VOID = ['cancelled', 'refund_pending', 'refunded', 'partially_refunded', 'disputed'];
const GOOD = ['paid', 'fulfilment_pending', 'forwarded', 'shipped', 'delivered'];

export const referralRewards: AgentHandler = async (ctx) => {
  const t = await loadReferralTerms(ctx.db);
  const expired = (await ctx.db.query(`UPDATE vouchers SET status='expired' WHERE status='active' AND expires_at <= $1`, [ctx.now])).rowCount ?? 0;
  const voided = (await ctx.db.query(`UPDATE referral_rewards r SET status='void', reason='order '||o.status, decided_at=$2
      FROM orders o WHERE o.id=r.order_id AND r.status='waiting' AND (o.status = ANY($1::text[]) OR o.is_synthetic)`, [VOID, ctx.now])).rowCount ?? 0;
  const due = (await ctx.db.query(`SELECT r.order_id, r.referrer_email, o.subtotal::float subtotal, o.currency_code FROM referral_rewards r JOIN orders o ON o.id=r.order_id
      WHERE r.status='waiting' AND o.status = ANY($1::text[]) AND NOT o.is_synthetic AND o.paid_at <= $2::timestamptz - make_interval(days => $3) ORDER BY o.paid_at LIMIT 200`,
    [GOOD, ctx.now, t.holdDays])).rows;
  let issued = 0, emailed = 0;
  const site = (ctx.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, ''); const brand = ctx.env.BRAND_NAME ?? 'BuySense';
  for (const r of due) {
    const fx = r.currency_code === 'USD' ? 1 : (await ctx.db.query(`SELECT rate::float FROM exchange_rates WHERE base='USD' AND quote=$1 ORDER BY fetched_at DESC LIMIT 1`, [r.currency_code])).rows[0]?.rate;
    if (!fx) continue;
    const amount = referrerReward(r.subtotal, t, fx, CURRENCY_MINOR_UNITS[r.currency_code] ?? 2);
    if (amount <= 0) { await ctx.db.query(`UPDATE referral_rewards SET status='void', reason='zero reward', decided_at=$2 WHERE order_id=$1`, [r.order_id, ctx.now]); continue; }
    const code = newCode(10);
    const expires = new Date(ctx.now.getTime() + t.voucherDays * 86400_000);
    const client = await ctx.db.connect();
    try {
      await client.query('BEGIN');
      const upd = await client.query(`UPDATE referral_rewards SET status='issued', voucher_code=$2, amount=$3, currency_code=$4, decided_at=$5 WHERE order_id=$1 AND status='waiting'`, [r.order_id, code, amount, r.currency_code, ctx.now]);
      if (upd.rowCount) await client.query(`INSERT INTO vouchers (code, email, amount, currency_code, source, expires_at) VALUES ($1,$2,$3,$4,'referral',$5)`, [code, r.referrer_email, amount, r.currency_code, expires]);
      await client.query('COMMIT');
      if (!upd.rowCount) continue;
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    issued++;
    const m = await sendMail(ctx.db, ctx.env, { kind: 'referral', to: r.referrer_email, relatedId: r.order_id, subject: `Your ${brand} referral voucher`,
      text: [`Thank you: a friend you referred bought from ${brand}.`, '', `Your voucher: ${code}`, `Value: ${amount.toFixed(2)} ${r.currency_code}, valid until ${expires.toISOString().slice(0, 10)}.`, '',
        'Enter it at checkout with this email address. It works on items sold and shipped by us; it never takes an item below its minimum price, and any unused value stays on the voucher.',
        `Terms: ${site}/refer`, '', brand].join('\n') });
    if (m.status === 'sent') emailed++;
  }
  const waiting = Number((await ctx.db.query(`SELECT count(*) n FROM referral_rewards WHERE status='waiting'`)).rows[0].n);
  const codes = Number((await ctx.db.query(`SELECT count(*) n FROM referral_codes`)).rows[0].n);
  // BuySense's own affiliate programme (owner 24 Dec 2026): commissions become due after the wait; the owner approves and pays.
  const affiliateSales = await matureAffiliateSales(ctx.db, ctx.now);
  return { enabled: t.enabled, terms: t, affiliateSales, referralCodes: codes, waiting, issued, emailed, voided, vouchersExpired: expired };
};
