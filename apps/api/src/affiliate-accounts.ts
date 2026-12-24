/** Creating affiliates (owner 24 Dec 2026), shared by the affiliate form, the account sign-up and the signed-in panel. */
import type pg from 'pg';
import { randomBytes } from 'node:crypto';
import { foundingState, newCode, sendMail, smtpConfig } from '@gacp/db';
import { AFFILIATE_FOUNDING_DAYS, AFFILIATE_POWDER_KEY, AFFILIATE_RATES, AFFILIATE_TERMS, affiliateLink, foundingRateLines, powderRateLine, type AffiliatePowderRates } from '@gacp/core';

const site = () => (process.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
const brand = () => process.env.BRAND_NAME ?? 'BuySense';

/** The owner's powder rates, as shares of the price; null until set in Admin → Affiliates. */
export const powderRates = async (db: pg.Pool): Promise<AffiliatePowderRates | null> => {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key=$1`, [AFFILIATE_POWDER_KEY])).rows[0]?.value;
  return typeof v?.jar === 'number' && typeof v?.bulk === 'number' ? { jar: v.jar, bulk: v.bulk } : null;
};
export const rateLines = (p: AffiliatePowderRates | null) => (p ? [...AFFILIATE_RATES, powderRateLine(p)] : AFFILIATE_RATES);

/** The welcome email with the code and the private results page. At most one an hour per person and 200 an hour in all. */
export async function sendWelcome(db: pg.Pool, a: { id: string; name: string; email: string; code: string; stats_token: string }): Promise<boolean> {
  if (!smtpConfig(process.env)) return false;
  const n = Number((await db.query(`SELECT count(*) n FROM email_log WHERE kind='affiliate_notice' AND status='sent' AND sent_at > now() - interval '1 hour'`)).rows[0].n);
  if (n >= Number(process.env.AFFILIATE_EMAILS_PER_HOUR ?? 200)) return false;
  const claim = await db.query(`UPDATE affiliate_accounts SET last_emailed_at=now() WHERE id=$1 AND (last_emailed_at IS NULL OR last_emailed_at < now() - interval '1 hour')`, [a.id]);
  if (!claim.rowCount) return false;
  const powder = await powderRates(db);
  const f = await foundingState(db, a.id);
  const better = f && !f.startedOn ? `**You are one of the first to join, so you get better terms for ${AFFILIATE_FOUNDING_DAYS} days**\n${foundingRateLines(f.rates).map((r) => `- ${r}`).join('\n')}\n- The days start when we have seen your first public post. Paste its link on your private page.\n\n` : '';
  const r = await sendMail(db, process.env, { kind: 'affiliate_notice', to: a.email, relatedId: a.id, subject: `Your ${brand()} affiliate link and code ${a.code}`,
    text: `Hello ${a.name},\n\nWelcome to the **${brand()} affiliate programme**.\n\n**Your code: ${a.code}**\n**Your link:** ${affiliateLink(site(), '/', a.code)}\n\n**What you earn**\n${rateLines(powder).map((r) => `- ${r}`).join('\n')}\n- Products sold by other stores, such as Amazon, do not earn.\n\n${better}**Please remember**\n- Say next to your link that it is an affiliate link or an ad.\n- A commission becomes due 30 days after the customer's payment, if the order was not refunded.\n\n[[See your links and results|${site()}/affiliates/me#t=${a.stats_token}]]\n\nKeep that page private. You can also see your results after signing in with this email: ${site()}/account/login?as=affiliate\n\nIf you did not ask to join, ignore this email or reply and we will remove you.\n\n--\n${brand()} · info@buysense.online\nTerms: ${site()}/affiliates#terms` }).catch(() => null);
  if (r?.status !== 'sent') await db.query(`UPDATE affiliate_accounts SET last_emailed_at=NULL WHERE id=$1`, [a.id]);
  return r?.status === 'sent';
}

export interface AffiliateRow { id: string; name: string; email: string; code: string; stats_token: string; status: string }

/** The affiliate with this email, or a new one with a fresh code. Callers must have the person's yes to the current terms. */
export async function joinAffiliate(db: pg.Pool, d: { name: string; email: string; country?: string | null; channel?: string | null }): Promise<{ row: AffiliateRow; created: boolean } | null> {
  for (let i = 0; i < 5; i++) {
    const row = (await db.query(`INSERT INTO affiliate_accounts (code, stats_token, name, email, country_code, channel, terms_version)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id, name, email, code, stats_token, status`,
      [newCode(8), randomBytes(24).toString('hex'), d.name, d.email, d.country ?? null, d.channel || null, AFFILIATE_TERMS.version])).rows[0];
    if (row) return { row, created: true };
    const old = (await db.query(`SELECT id, name, email, code, stats_token, status FROM affiliate_accounts WHERE email=$1`, [d.email])).rows[0];
    if (old) return { row: old, created: false };
  }
  return null;
}

/** Account names allow more characters than the affiliate form; the name goes into an email, so keep plain text only. */
export const plainName = (n: string) => { const c = n.replace(/https?:\S*|www\.\S*/gi, '').replace(/[<>\[\]|*\r\n]/g, ' ').replace(/\s+/g, ' ').trim(); return c.length >= 2 ? c.slice(0, 120) : 'Affiliate'; };
