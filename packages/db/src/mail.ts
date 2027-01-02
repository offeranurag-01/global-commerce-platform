import nodemailer from 'nodemailer';
import { promises as dns } from 'node:dns';
import type pg from 'pg';
import { emailHtml, emailPlainText } from './email-html.js';
import { coldEmailBlockedByDomain } from '@gacp/core';

/**
 * Outgoing email through the owner's SMTP mailbox (Hostinger by default).
 * The password lives only in the SMTP_PASSWORD env var; it is never stored or logged.
 */
export interface SmtpConfig { host: string; port: number; secure: boolean; user: string; pass: string; from: string; dailyLimit: number }

/** Owner 31 Dec 2026: "sender name - Team Buysense not Anurag", for every email from now on. The display name is fixed;
 *  only the address comes from MAIL_FROM (its <address> part) or SMTP_USER, so an old MAIL_FROM with a person's name no longer shows. */
export const SENDER_DISPLAY_NAME = 'Team BuySense';
export function senderAddress(env: Record<string, string | undefined>): string {
  const raw = (env.MAIL_FROM ?? '').trim();
  return (raw.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] ?? (/^[^\s<>"]+@[^\s<>"]+$/.test(raw) ? raw : '')) || String(env.SMTP_USER ?? '');
}
/** A per-email sender name (owner 31 Dec: press, talks and partner emails keep the owner's name): letters, spaces and . , ' & - only. */
export function cleanSenderName(name: unknown): string | null {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim();
  return n && n.length <= 60 && /^[\p{L}\p{M} .,'&-]+$/u.test(n) ? n : null;
}
export function senderFrom(env: Record<string, string | undefined>, name?: string | null): string {
  return `${cleanSenderName(name) ?? SENDER_DISPLAY_NAME} <${senderAddress(env)}>`;
}

export function smtpConfig(env: Record<string, string | undefined>): SmtpConfig | null {
  if (!env.SMTP_USER || !env.SMTP_PASSWORD) return null;
  const port = Number(env.SMTP_PORT ?? 465);
  return {
    host: env.SMTP_HOST ?? 'smtp.hostinger.com', port, secure: port === 465, user: env.SMTP_USER, pass: env.SMTP_PASSWORD,
    from: senderFrom(env), dailyLimit: Number(env.MAIL_DAILY_LIMIT ?? 1000), // Hostinger Business Starter: 1,000 a day per mailbox, rolling 24 h (22 Dec: 300 throttled outreach)
  };
}

export type MailKind = 'selftest' | 'alert_confirm' | 'price_alert' | 'support_reply' | 'owner_report' | 'order_confirmation' | 'order_shipped' | 'order_update' | 'newsletter_confirm' | 'marketing' | 'referral' | 'account_code' | 'account_notice' | 'request_confirm' | 'request_match' | 'business_quote' | 'supplier_outreach' | 'supplier_notice' | 'rfq_quote' | 'buyer_outreach' | 'rfq_first_answer' | 'owner_message' | 'consultant_notice' | 'owner_alert' | 'affiliate_notice';
export interface MailInput { kind: MailKind; to: string; subject: string; text: string; replyTo?: string; relatedId?: string; listUnsubscribe?: string; cc?: string[]; plainOnly?: boolean; fromName?: string | null }
export type MailResult = { status: 'sent'; messageId: string } | { status: 'failed' | 'skipped' | 'blocked'; error: string };

type Transport = { sendMail(m: Record<string, unknown>): Promise<{ messageId: string }>; verify(): Promise<unknown> };
let transportFactory: (c: SmtpConfig) => Transport = (c) =>
  nodemailer.createTransport({ host: c.host, port: c.port, secure: c.secure, auth: { user: c.user, pass: c.pass }, connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000 }) as unknown as Transport;
/** Tests replace the transport; production always uses nodemailer. */
export function setMailTransportForTests(f: (c: SmtpConfig) => Transport) { transportFactory = f; }

/** Owner 19 Dec 2026: every email goes as formatted HTML with a plain-text fallback (see email-html.ts). */
export function mailBodies(m: Pick<MailInput, 'text' | 'subject' | 'plainOnly'>): { text: string; html?: string } {
  if (m.plainOnly) return { text: m.text };
  return { text: emailPlainText(m.text), html: emailHtml(m.text, { title: oneLine(m.subject) }) };
}

const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 200);

/**
 * Owner 2 Jan 2027: "where you provide email id .. give whatsapp no .. so that people send whatsapp". Every email to a buyer,
 * supplier, affiliate or customer ends with both ways to reach us. Internal emails (owner reports and alerts, self-tests) and
 * emails that already carry a WhatsApp link are left as they are.
 */
// owner_message = letters the teams write by hand (they sign them themselves, with phone and WhatsApp).
const CONTACT_SKIP = new Set(['selftest', 'owner_report', 'owner_alert', 'owner_message']);
export function contactLine(env: Record<string, string | undefined> = {}): string {
  const digits = (env.WHATSAPP_NUMBER || '919151554418').replace(/\D/g, '');
  const shown = digits.startsWith('91') && digits.length === 12 ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}` : `+${digits}`;
  return `Questions? Email info@buysense.online or WhatsApp ${shown}: https://wa.me/${digits}`;
}
export function withContactLine(kind: string, text: string, env: Record<string, string | undefined> = {}): string {
  if (CONTACT_SKIP.has(kind) || /wa\.me\//.test(text)) return text;
  const hasFooter = text.split('\n').some((l) => l.trim() === '--');
  return `${text.replace(/\s+$/, '')}\n\n${hasFooter ? '' : '--\n'}${contactLine(env)}`;
}

const COLD_KINDS = new Set(['buyer_outreach', 'supplier_outreach']);
/** 29 Dec 2026 (mail-tester 4.4/10, SUBJ_BUY +1.5): a subject that starts with "Buy" ("BuySense", "Buyer", "Buying"), after any
 * "Re:" or "Fwd:", scores as spam. Outreach and the threads' hand emails with such a subject are not sent. */
export const SPAMMY_SUBJECT = /^\s*(?:(?:re|fwd?|aw)\s*:\s*)*buy/i;
const SUBJECT_KINDS = new Set(['buyer_outreach', 'supplier_outreach', 'owner_message']);

export async function sendMail(db: pg.Pool, env: Record<string, string | undefined>, m: MailInput): Promise<MailResult> {
  const c = smtpConfig(env);
  const log = async (status: string, id: string | null, error: string | null) =>
    db.query(`INSERT INTO email_log (kind, to_email, subject, status, provider_message_id, error, related_id) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [m.kind, m.to, oneLine(m.subject), status, id, error, m.relatedId ?? null]);
  // 23 Dec: cold outreach never goes to a country-code domain we may not email (.de, .fr, .eu, .ch, .pk…), whatever
  // country the prospect was saved with. One check here covers every agent that sends cold email.
  if (COLD_KINDS.has(m.kind)) {
    const blocked = coldEmailBlockedByDomain(m.to);
    if (blocked) { await log('skipped', null, blocked); return { status: 'blocked', error: blocked }; }
  }
  if (SUBJECT_KINDS.has(m.kind) && SPAMMY_SUBJECT.test(m.subject)) {
    const why = 'subject starts with "Buy" (spam rule 29 Dec): start with the item or the request';
    await log('skipped', null, why); return { status: 'failed', error: why }; // 'failed', not 'blocked': A37 reads 'blocked' as a dead domain
  }
  if (!c) { await log('skipped', null, 'SMTP not configured'); return { status: 'skipped', error: 'SMTP not configured' }; }
  const today = Number((await db.query(`SELECT count(*) n FROM email_log WHERE status='sent' AND sent_at > now() - interval '24 hours'`)).rows[0].n);
  if (today >= c.dailyLimit) { await log('skipped', null, 'daily send limit reached'); return { status: 'skipped', error: 'daily send limit reached' }; }
  try {
    const headers: Record<string, string> = {};
    if (m.listUnsubscribe) { headers['List-Unsubscribe'] = `<${m.listUnsubscribe}>`; headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'; }
    const r = await transportFactory(c).sendMail({ from: m.fromName ? senderFrom(env, m.fromName) : c.from, to: m.to, ...(m.cc?.length ? { cc: m.cc } : {}), replyTo: m.replyTo, subject: oneLine(m.subject), ...mailBodies({ ...m, text: withContactLine(m.kind, m.text, env) }), headers });
    // 25 Dec: the email has gone. A failure to record it (e.g. a database timeout) must never be reported as a failed send,
    // or the caller would try again and send it twice. One more try, then the caller's own record is all there is.
    await log('sent', r.messageId ?? null, null).catch(() => log('sent', r.messageId ?? null, null)).catch((e) => console.error('[mail] sent but not recorded in email_log', m.kind, String((e as Error)?.message ?? e).slice(0, 200)));
    return { status: 'sent', messageId: r.messageId };
  } catch (e) {
    const msg = String((e as Error).message ?? e).replace(c.pass, '***').slice(0, 300);
    await log('failed', null, msg);
    return { status: 'failed', error: msg };
  }
}

export async function verifySmtp(env: Record<string, string | undefined>): Promise<{ ok: boolean; error?: string }> {
  const c = smtpConfig(env);
  if (!c) return { ok: false, error: 'SMTP_USER and SMTP_PASSWORD are not set' };
  try { await transportFactory(c).verify(); return { ok: true }; } catch (e) { return { ok: false, error: String((e as Error).message).replace(c.pass, '***').slice(0, 300) }; }
}

/** Deliverability records for the sending domain (SPF, DKIM, DMARC, MX). */
export async function checkMailDns(domain: string, resolver: Pick<typeof dns, 'resolveTxt' | 'resolveMx' | 'resolveCname'> = dns) {
  const txt = async (n: string) => { try { return (await resolver.resolveTxt(n)).map((r) => r.join('')); } catch { return []; } };
  const spf = (await txt(domain)).find((t) => t.toLowerCase().startsWith('v=spf1')) ?? null;
  const dmarc = (await txt(`_dmarc.${domain}`)).find((t) => t.toUpperCase().startsWith('V=DMARC1')) ?? null;
  const dkim: string[] = [];
  for (const sel of ['hostingermail-a', 'hostingermail-b', 'hostingermail-c', 'default']) {
    const name = `${sel}._domainkey.${domain}`;
    let found = false;
    try { found = (await resolver.resolveCname(name)).length > 0; } catch { /* not a CNAME */ }
    if (!found) found = (await txt(name)).some((t) => t.includes('p='));
    if (found) dkim.push(sel);
  }
  let mx: string[] = [];
  try { mx = (await resolver.resolveMx(domain)).map((r) => r.exchange); } catch { /* none */ }
  return {
    spf, spfIncludesHostinger: !!spf && spf.includes('_spf.mail.hostinger.com'), dkimSelectors: dkim, dmarc, mx,
    ok: !!spf && spf.includes('_spf.mail.hostinger.com') && dkim.length > 0 && !!dmarc,
  };
}
