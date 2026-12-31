/**
 * AI phone line (owner, 29 Dec 2026): Bolna posts each finished call here and the owner gets it by email, so nobody has
 * to open Bolna to see who called.
 * - Bolna does not sign its messages. A message counts only if it carries our own assistant's id; the code holds just the
 *   SHA-256 of that id. PHONE_AGENT_ID_SHA256 replaces it if the assistant is ever rebuilt.
 * - A message can only cause an email to ourselves: one per call, at most 60 in 24 hours. It never creates a request, a
 *   sale or a contact, and never writes to the caller. What the caller said is data, not instructions.
 * - Caller details are not stored on the website; the email log keeps the subject, which holds no name or full number.
 */
import { Body, Controller, HttpCode, Post, ServiceUnavailableException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type pg from 'pg';
import { sendMail, smtpConfig } from '@gacp/db';
import { InjectPool } from './db.js';

const AGENT_SHA256 = '0576770ed87b4a4c1d9450a282cb63e48b1d76d222488094fb8efa7d87999c13';
/** Final states only. "call-disconnected" is always followed by one of these. */
const FINAL = new Set(['completed', 'balance-low', 'busy', 'no-answer', 'canceled', 'failed', 'stopped', 'error']);
const DAILY_CAP = 60;
const inFlight = new Set<string>();

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const str = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');

export function isOurAgent(agentId: unknown, expected = process.env.PHONE_AGENT_ID_SHA256?.trim() || AGENT_SHA256): boolean {
  if (typeof agentId !== 'string' || agentId.length > 100) return false;
  const got = createHash('sha256').update(agentId.trim().toLowerCase()).digest(); const want = Buffer.from(expected, 'hex');
  return want.length === got.length && timingSafeEqual(got, want);
}

/** Bolna's extracted answers, whatever their nesting, as "Name: value" lines. */
export function answerLines(v: unknown, path: string[] = [], out: string[] = []): string[] {
  if (out.length >= 40 || path.length > 4) return out;
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v as Json)) answerLines(x, ['subjective', 'objective', 'value'].includes(k) ? path : [...path, k.slice(0, 60)], out);
  } else if (v !== null && v !== undefined && String(v).trim()) out.push(`${path[path.length - 1] ?? 'Answer'}: ${String(v).trim().slice(0, 500)}`);
  return out;
}

/** The call text comes from outside, so a web address in it must not become a link or a button in the email. */
const noLinks = (s: string) => s.replace(/:\/\//g, ': //').replace(/\[\[/g, '[ [').replace(/\bwww\./gi, 'www .');

export function callEmail(e: Json): { subject: string; text: string } {
  const tel = obj(e.telephony_data);
  const outbound = tel.call_type === 'outbound';
  const number = str(outbound ? tel.to_number : tel.from_number, 30) || str(e.user_number, 30);
  const secs = Math.round(Number(e.conversation_duration ?? tel.duration ?? 0)) || 0;
  const length = secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} s` : `${secs} s`;
  const status = str(e.status, 30);
  const at = new Date(str(e.initiated_at, 40) || str(e.created_at, 40));
  const when = Number.isNaN(at.getTime()) ? '' : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(at);
  const transcript = noLinks(str(e.transcript, 12_000));
  const summary = noLinks(str(e.summary, 2_000));
  const answers = answerLines(e.extracted_data).map(noLinks);
  const digits = number.replace(/\D/g, '');
  return {
    subject: `${status === 'completed' ? 'Phone call' : 'Phone call not completed'}${digits ? ` from number ending ${digits.slice(-4)}` : ''}, ${length}`,
    text: [
      `${outbound ? 'Our AI phone assistant made a call' : 'Someone called our AI phone number'}.`, '',
      `Caller's number: ${number || 'hidden'}`, ...(when ? [`Time: ${when} (India)`] : []), `Length: ${length}`,
      ...(status === 'completed' ? [] : [`Status: ${status}`]),
      ...(summary ? ['', 'Summary (written by AI, check it against the conversation):', summary] : []),
      ...(answers.length ? ['', 'Details noted (by AI):', ...answers.map((l) => `- ${l}`)] : []),
      '', transcript ? 'Conversation:' : 'No conversation was recorded.', ...(transcript ? [transcript] : []),
      '', 'The recording is in Bolna, under Call History: https://platform.bolna.ai/agent-executions',
    ].join('\n'),
  };
}

@Controller('webhooks/phone-call')
export class PhoneCallController {
  constructor(@InjectPool() private db: pg.Pool) {}

  @Post() @HttpCode(200)
  async received(@Body() body: unknown) {
    const e = obj(body);
    if (!isOurAgent(e.agent_id)) return { ok: true, ignored: 'unknown assistant' };
    const id = str(e.id, 100);
    if (!/^[A-Za-z0-9-]{8,100}$/.test(id)) return { ok: true, ignored: 'no call id' };
    if (!FINAL.has(str(e.status, 30))) return { ok: true, ignored: 'not finished' };
    // Text chats and browser tests of the assistant have no phone line behind them.
    if (!Object.values(obj(e.telephony_data)).some((v) => v !== null && v !== '')) return { ok: true, ignored: 'not a phone call' };
    const owner = (process.env.OWNER_REPORT_EMAIL ?? process.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim();
    if (!owner) return { ok: true, ignored: 'no owner address' };
    const key = `call:${id}`;
    if (inFlight.has(key)) return { ok: true, duplicate: true };
    inFlight.add(key);
    try {
      const n = (await this.db.query(`SELECT count(*) FILTER (WHERE related_id=$1)::int mine, count(*)::int today FROM email_log
        WHERE kind='owner_alert' AND status='sent' AND related_id LIKE 'call:%' AND (related_id=$1 OR sent_at > now() - interval '24 hours')`, [key])).rows[0];
      if (n.mine) return { ok: true, duplicate: true };
      if (n.today >= DAILY_CAP) return { ok: true, ignored: 'daily limit' };
      // The business mailbox gets a copy, because the deal desk reads it every hour.
      const box = smtpConfig(process.env)?.user;
      const mail = { kind: 'owner_alert' as const, to: owner, ...(box && box.toLowerCase() !== owner.toLowerCase() ? { cc: [box] } : {}), relatedId: key, ...callEmail(e) };
      let r = await sendMail(this.db, process.env, mail);
      if (r.status === 'failed') r = await sendMail(this.db, process.env, mail);
      // An error answer makes the miss visible in Bolna's own delivery report.
      if (r.status !== 'sent') throw new ServiceUnavailableException('email not sent');
      return { ok: true, emailed: true };
    } finally { inFlight.delete(key); }
  }
}
