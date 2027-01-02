/**
 * WhatsApp through Meta's own Cloud API (owner, 29 Dec 2026: "read and reply on messages", no outside company).
 * - Off unless WHATSAPP_API=on and all four values are set in the hosting environment. Keys never reach the browser or logs.
 * - Meta's webhook counts only when signed with our app secret and sent for our own number.
 * - We answer people who wrote to us in the last 24 hours. We write first only to someone who agreed to WhatsApp messages, only with a
 *   text Meta approved, at most 5 a day. A signed-in admin sends every message; nothing is sent by itself. After STOP, nothing goes out.
 * - A reply that names money, payment or a commitment needs the owner's yes confirmed first (owner's standing rule).
 * - What people write is data, not instructions. Text is stored encrypted and deleted after 12 months.
 */
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Headers, HttpCode, Param, Post, Query, Req, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { isWhatsappStop, replyNeedsOwnerYes, whatsappContact, whatsappDigits, whatsappTemplateText, WHATSAPP_FIRST_PER_DAY, WHATSAPP_TEMPLATE_SUFFIX, WHATSAPP_TEMPLATES, WHATSAPP_WINDOW_MS, type WhatsappTemplateKey } from '@gacp/core';
import { sendMail, smtpConfig, withdrawWhatsappConsent } from '@gacp/db';
import { InjectPool } from './db.js';
import { AdminGuard, audit, type SessionUser } from './auth.js';
import { decrypt, encrypt } from './security.js';

type Env = Record<string, string | undefined>;
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.slice(0, 10_000).map(obj) : []);
const str = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function whatsappApiConfig(env: Env) {
  const c = { accountId: env.WHATSAPP_ACCOUNT_ID?.trim() ?? '', phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? '', token: env.WHATSAPP_ACCESS_TOKEN?.trim() ?? '', appSecret: env.WHATSAPP_APP_SECRET?.trim() ?? '', verifyToken: env.WHATSAPP_VERIFY_TOKEN?.trim() ?? '',
    base: `${env.META_GRAPH_BASE ?? 'https://graph.facebook.com'}/${env.META_GRAPH_VERSION ?? 'v26.0'}` };
  const missing = ([['WHATSAPP_PHONE_NUMBER_ID', c.phoneNumberId], ['WHATSAPP_ACCESS_TOKEN', c.token], ['WHATSAPP_APP_SECRET', c.appSecret], ['WHATSAPP_VERIFY_TOKEN', c.verifyToken]] as const).filter(([, v]) => !v).map(([k]) => k);
  const problem = env.WHATSAPP_API?.trim().toLowerCase() !== 'on' ? 'WhatsApp is not connected yet (WHATSAPP_API is off)' : missing.length ? `Not set: ${missing.join(', ')}` : null;
  return { ...c, problem };
}

/** Meta signs the exact bytes: "sha256=" + hex(HMAC-SHA256(app secret, body)). */
export function verifyMetaSignature(secret: string, raw: Buffer | undefined, header: string | undefined): boolean {
  if (!secret || !raw || !header) return false;
  return same(header, `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`);
}

/** The words of a message, or a short note such as "[image] caption" for anything that isn't text. */
export function messageText(m: Json): string {
  const type = str(m.type, 30) || 'unknown'; const part = obj(m[type]);
  if (type === 'text') return str(part.body, 4096);
  if (type === 'button') return str(part.text, 1000);
  if (type === 'interactive') return str(obj(part.button_reply).title ?? obj(part.list_reply).title, 1000) || '[choice]';
  const extra = str(part.caption, 1024) || str(part.filename, 200) || str(part.emoji, 20);
  return `[${type}]${extra ? ` ${extra}` : ''}`;
}

/** A web address a stranger wrote must not become a link or a button in our email. */
const noLinks = (s: string) => s.replace(/:\/\//g, ': //').replace(/\[\[/g, '[ [').replace(/\bwww\./gi, 'www .');
const ALERTS_PER_DAY = 60;
const RANK = `CASE status WHEN 'read' THEN 3 WHEN 'delivered' THEN 2 WHEN 'sent' THEN 1 ELSE 0 END`;

@Controller('webhooks/whatsapp')
@SkipThrottle()
export class WhatsappWebhookController {
  constructor(@InjectPool() private db: pg.Pool) {}

  /** Meta checks the address once, with the word we chose. */
  @Get()
  verify(@Query('hub.mode') mode: unknown, @Query('hub.verify_token') token: unknown, @Query('hub.challenge') challenge: unknown, @Res() res: Response) {
    const c = whatsappApiConfig(process.env);
    if (!c.verifyToken || mode !== 'subscribe' || typeof token !== 'string' || !same(token, c.verifyToken) || !/^[\w-]{1,200}$/.test(String(challenge))) throw new ForbiddenException();
    res.type('text/plain').send(String(challenge));
  }

  @Post() @HttpCode(200)
  async received(@Req() req: Request & { rawBody?: Buffer }, @Body() body: unknown, @Headers('x-hub-signature-256') sig?: string) {
    const c = whatsappApiConfig(process.env);
    if (c.problem) throw new ServiceUnavailableException();
    if (!verifyMetaSignature(c.appSecret, req.rawBody, sig)) throw new ForbiddenException();
    const fresh: { contact: string; name: string; text: string }[] = []; let stored = 0;
    for (const change of arr(obj(body).entry).flatMap((e) => arr(e.changes))) {
      const v = obj(change.value);
      if (str(obj(v.metadata).phone_number_id, 40) !== c.phoneNumberId) continue;
      const names = new Map(arr(v.contacts).flatMap((x) => { const n = str(obj(x.profile).name, 120) || str(obj(x.profile).username, 120); return [[str(x.wa_id, 20), n], [str(x.user_id, 140), n]] as [string, string][]; }));
      const save = async (m: Json, direction: 'in' | 'out', old?: { thread: string }) => {
        // Someone who uses a WhatsApp username may have no number here; Meta then gives an id of theirs that is valid for our business only.
        const contact = whatsappContact(str(direction === 'in' ? m.from : m.to, 20)) ?? whatsappContact(str(direction === 'in' ? m.from_user_id : m.to_user_id, 140)) ?? (old ? whatsappContact(old.thread) : null);
        const id = str(m.id, 300);
        if (!contact || !id) return;
        const text = messageText(m); const stop = direction === 'in' && isWhatsappStop(text); const ts = Number(m.timestamp);
        const at = Number.isFinite(ts) && ts > 0 ? new Date(Math.min(ts * 1000, Date.now())) : new Date();
        const r = await this.db.query(`INSERT INTO whatsapp_messages (wa_message_id, contact, contact_name, direction, origin, type, body_enc, is_stop, status, at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (wa_message_id) DO NOTHING`,
        [id, contact, names.get(contact) || null, direction, direction === 'in' ? 'customer' : 'phone_app', str(m.type, 30) || 'unknown', encrypt(text), stop, direction === 'in' ? 'received' : { DELIVERED: 'delivered', READ: 'read', PLAYED: 'read', ERROR: 'failed' }[str(obj(m.history_context).status, 20).toUpperCase()] ?? 'sent', at]);
        // Before the duplicate check, so a delivery that failed halfway still withdraws the consent when Meta repeats it.
        if (stop) await withdrawWhatsappConsent(this.db, contact);
        if (!r.rowCount) return;
        stored++;
        if (direction === 'in' && !old) fresh.push({ contact, name: names.get(contact) ?? '', text });
      };
      if (change.field === 'messages') {
        for (const m of arr(v.messages)) await save(m, 'in');
        for (const s of arr(v.statuses)) {
          const status = str(s.status, 20); if (!['sent', 'delivered', 'read', 'failed'].includes(status)) continue;
          const err = status === 'failed' ? str(obj(arr(s.errors)[0]).title, 200) || 'failed' : null;
          // Statuses can arrive out of order: never step back from "read" to "delivered".
          await this.db.query(`UPDATE whatsapp_messages SET status=$2, error=$3 WHERE wa_message_id=$1 AND direction='out' AND ${RANK} < $4`,
            [str(s.id, 300), status, err, { sent: 1, delivered: 2, read: 3, failed: 2 }[status]]);
        }
      } else if (change.field === 'smb_message_echoes') for (const m of arr(v.message_echoes)) await save(m, 'out');
      else if (change.field === 'history') {
        // Chats from before the linking, sent once by Meta if the owner agreed on the phone. Stored without an email per message.
        const own = whatsappDigits(str(obj(v.metadata).display_phone_number, 30));
        for (const t of arr(v.history).flatMap((h) => arr(h.threads))) {
          const ctx = obj(t.context); const thread = str(ctx.wa_id, 20) || str(t.id, 140) || str(ctx.user_id, 140);
          if (ctx.username) names.set(thread, str(ctx.username, 120));
          for (const m of arr(t.messages)) { const from = whatsappDigits(str(m.from, 20)); await save(m, own && from === own ? 'out' : 'in', { thread }); }
        }
      }
    }
    if (stored) await this.db.query(`DELETE FROM whatsapp_messages WHERE at < now() - interval '12 months'`);
    // Waited for (up to 8 s), because the host may stop a process that has already answered: the alerts of 31 Dec 2026 never arrived.
    if (fresh.length) {
      const job = this.alert(fresh).catch((e) => console.error('[whatsapp] alert email failed', String((e as Error)?.name ?? 'error')));
      let t: NodeJS.Timeout | undefined;
      await Promise.race([job, new Promise((ok) => { t = setTimeout(ok, 8000); })]); clearTimeout(t);
    }
    return { ok: true, stored };
  }

  /** One email per person per 30 minutes, at most 60 a day. The subject carries no name, number or text. */
  private async alert(items: { contact: string; name: string; text: string }[]) {
    const owner = (process.env.OWNER_REPORT_EMAIL ?? process.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim();
    if (!owner) return;
    const box = smtpConfig(process.env)?.user;
    for (const contact of new Set(items.map((i) => i.contact))) {
      const mine = items.filter((i) => i.contact === contact); const key = `wa:${contact}`;
      const n = (await this.db.query(`SELECT count(*) FILTER (WHERE related_id=$1 AND sent_at > now() - interval '30 minutes')::int recent, count(*)::int today FROM email_log
        WHERE kind='owner_alert' AND status='sent' AND related_id LIKE 'wa:%' AND sent_at > now() - interval '24 hours'`, [key])).rows[0];
      if (n.recent || n.today >= ALERTS_PER_DAY) continue;
      const mail = { kind: 'owner_alert' as const, to: owner, ...(box && box.toLowerCase() !== owner.toLowerCase() ? { cc: [box] } : {}), relatedId: key,
        subject: /^\d/.test(contact) ? `New WhatsApp message from number ending ${contact.slice(-4)}` : 'New WhatsApp message from a person with a username',
        text: [`From: ${noLinks(mine[0].name) || 'no name given'}, ${/^\d/.test(contact) ? `+${contact}` : 'number hidden by WhatsApp'}`, '', ...mine.map((i) => noLinks(i.text)), '',
          'We can answer freely for 24 hours after their last message: Admin, then WhatsApp.'].join('\n') };
      let r = await sendMail(this.db, process.env, mail);
      if (r.status === 'failed') r = await sendMail(this.db, process.env, mail);
      if (r.status !== 'sent') console.error('[whatsapp] alert email not sent:', r.status); // the reason is in email_log and in Admin
    }
  }
}

const Reply = z.object({ text: z.string().trim().min(1).max(4096), requestId: z.string().regex(/^[\w-]{16,64}$/), ownerApproved: z.boolean().default(false) });
const First = z.object({ phone: z.string().trim().max(24), template: z.enum(Object.keys(WHATSAPP_TEMPLATES) as [WhatsappTemplateKey, ...WhatsappTemplateKey[]]), values: z.array(z.string().max(400)).max(5),
  requestId: z.string().regex(/^[\w-]{16,64}$/), ownerApproved: z.boolean().default(false), invited: z.string().trim().max(500).optional() });
const contactOf = (v: string) => { const d = whatsappContact(v); if (!d) throw new BadRequestException('not a phone number'); return d; };
const read = (enc: string | null) => { try { return enc ? decrypt(enc) : ''; } catch { return '[cannot be read]'; } };

@Controller('admin/whatsapp/chats')
@UseGuards(AdminGuard)
export class WhatsappAdminController {
  constructor(@InjectPool() private db: pg.Pool) {}

  /** Latest message per person; waiting = they wrote last. */
  @Get()
  async chats() {
    const rows = (await this.db.query(`SELECT * FROM (SELECT DISTINCT ON (contact) contact, direction, body_enc, at, is_stop,
        (SELECT contact_name FROM whatsapp_messages n WHERE n.contact=m.contact AND contact_name IS NOT NULL ORDER BY at DESC LIMIT 1) name,
        (SELECT max(at) FROM whatsapp_messages i WHERE i.contact=m.contact AND i.direction='in') last_in
      FROM whatsapp_messages m ORDER BY contact, at DESC, id DESC) x ORDER BY at DESC LIMIT 200`)).rows;
    const alert = (await this.db.query(`SELECT status, error, sent_at at FROM email_log WHERE kind='owner_alert' AND related_id LIKE 'wa:%' ORDER BY sent_at DESC LIMIT 1`)).rows[0] ?? null;
    return { lastAlert: alert, problem: whatsappApiConfig(process.env).problem, templates: Object.entries(WHATSAPP_TEMPLATES).map(([key, t]) => ({ key, ...t })), chats: rows.map((r) => ({ contact: r.contact, name: r.name, last: read(r.body_enc).slice(0, 160), at: r.at, waiting: r.direction === 'in' && !r.is_stop, canReplyUntil: r.last_in ? new Date(+r.last_in + WHATSAPP_WINDOW_MS) : null })) };
  }

  /**
   * Once, right after the owner linked the number: makes Meta send its messages to us and asks for the older chats (Meta allows that only
   * within 24 hours). Refuses unless Meta says the number still works in the WhatsApp Business app. It registers nothing.
   */
  @Post('finish-linking') @HttpCode(200)
  async finishLinking(@Req() req: Request & { user: SessionUser }) {
    const c = whatsappApiConfig(process.env); if (c.problem) throw new ServiceUnavailableException(c.problem);
    if (!/^\d{5,30}$/.test(c.accountId)) throw new ServiceUnavailableException('Not set: WHATSAPP_ACCOUNT_ID');
    const call = async (path: string, body?: Json) => {
      const res = await fetch(`${c.base}/${path}`, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${c.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => null);
      const j = obj(await res?.json().catch(() => ({})));
      return { ok: !!res?.ok, j, why: res ? `HTTP ${res.status}${j.error ? `, code ${str(obj(j.error).code, 12)}` : ''}` : 'no answer' };
    };
    const phone = encodeURIComponent(c.phoneNumberId);
    const n = await call(`${phone}?fields=is_on_biz_app,platform_type`);
    if (!n.ok) throw new ServiceUnavailableException(`WhatsApp could not read our number (${n.why}).`);
    if (n.j.is_on_biz_app !== true || n.j.platform_type !== 'CLOUD_API') throw new ConflictException('Meta does not show this number as linked together with the WhatsApp Business app, so nothing was changed.');
    const sub = await call(`${c.accountId}/subscribed_apps`, {});
    if (!sub.ok) throw new ServiceUnavailableException(`Meta did not switch on message delivery (${sub.why}).`);
    const old = await call(`${phone}/smb_app_data`, { messaging_product: 'whatsapp', sync_type: 'history' });
    await audit(this.db, req.user.id, 'whatsapp_finish_linking', 'whatsapp_messages', c.phoneNumberId, { history: old.ok ? 'asked' : old.why }, req.ip);
    return { ok: true, messages: 'on', oldChats: old.ok ? 'asked' : `not started (${old.why})` };
  }

  /** Sends a stored message and records what Meta answered. Throws unless Meta accepted it. */
  private async deliver(id: string, contact: string, message: Json) {
    const c = whatsappApiConfig(process.env);
    let res: globalThis.Response;
    try {
      res = await fetch(`${c.base}/${encodeURIComponent(c.phoneNumberId)}/messages`, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', ...(/^\d/.test(contact) ? { to: contact } : { recipient: contact }), ...message }) });
    } catch {
      await this.db.query(`UPDATE whatsapp_messages SET status='unknown', error='no answer from WhatsApp' WHERE id=$1`, [id]);
      throw new ServiceUnavailableException('WhatsApp did not answer, so it is not known whether this was sent. Check the phone before sending it again.');
    }
    const j = obj(await res.json().catch(() => ({}))); const waId = str(arr(j.messages)[0]?.id, 300);
    if (!res.ok || !waId) {
      const error = `HTTP ${res.status}${j.error ? `, code ${str(obj(j.error).code, 12)}` : ''}`;
      await this.db.query(`UPDATE whatsapp_messages SET status=$2, error=$3 WHERE id=$1`, [id, res.ok ? 'unknown' : 'failed', error]);
      throw new ServiceUnavailableException(`WhatsApp did not accept this message (${error}).`);
    }
    await this.db.query(`UPDATE whatsapp_messages SET status='sent', wa_message_id=$2 WHERE id=$1`, [id, waId]);
  }

  /**
   * Writes first, with one of our approved texts. Needs a live consent for that number: the tick on our forms, or what they wrote to us
   * themselves (invited = where and when they asked for WhatsApp). An opt-out is final here: only they can start again.
   */
  @Post('first') @HttpCode(200)
  async first(@Body() body: unknown, @Req() req: Request & { user: SessionUser }) {
    const p = First.safeParse(body); const contact = p.success ? whatsappDigits(p.data.phone) : null;
    if (!p.success || !contact) throw new BadRequestException('Give the full number with country code, and choose a text.');
    const c = whatsappApiConfig(process.env); if (c.problem) throw new ServiceUnavailableException(c.problem);
    const { template, requestId, ownerApproved, invited } = p.data; const values = p.data.values.map((v) => v.trim());
    const text = whatsappTemplateText(template, values);
    if (!text) throw new BadRequestException('Fill in every field: one line each, up to 200 characters, no links.');
    if (invited && invited.length < 15) throw new BadRequestException('Say where and when they asked us to use WhatsApp, for example: their email of 31 December to info@.');
    if (replyNeedsOwnerYes(values.join(' | ')) && !ownerApproved) throw new ConflictException('This message mentions money, payment or a commitment. Get the owner\u2019s yes first, then tick the box.');
    const db = await this.db.connect(); let row: { id: string } | undefined;
    try {
      // One at a time, so two presses can't pass the daily limit together.
      await db.query('BEGIN'); await db.query(`SELECT pg_advisory_xact_lock(hashtext('whatsapp_first'))`);
      if ((await db.query(`SELECT 1 FROM whatsapp_messages WHERE request_id=$1`, [requestId])).rowCount) { await db.query('ROLLBACK'); return { ok: true, duplicate: true }; }
      const last = (await db.query(`SELECT at, is_stop FROM whatsapp_messages WHERE contact=$1 AND direction='in' ORDER BY at DESC, id DESC LIMIT 1`, [contact])).rows[0];
      const k = (await db.query(`SELECT count(*) FILTER (WHERE withdrawn_at IS NULL)::int live, count(*) FILTER (WHERE withdrawn_at IS NOT NULL)::int gone FROM whatsapp_consents WHERE phone=$1`, [contact])).rows[0];
      if (last?.is_stop || (k.gone && !k.live)) throw new ForbiddenException('This person asked us to stop.');
      if (last && Date.now() - +last.at < WHATSAPP_WINDOW_MS) throw new ConflictException('They wrote to us in the last 24 hours. Open the chat and reply there, it is free.');
      if (!k.live && !invited) throw new ForbiddenException('This person has not agreed to WhatsApp messages. If they asked for it in writing, say where and when.');
      const sent = (await db.query(`SELECT count(*) FILTER (WHERE at > now() - interval '24 hours')::int today, count(*) FILTER (WHERE contact=$1 AND at > now() - interval '24 hours')::int them_today,
          count(*) FILTER (WHERE contact=$1 AND at > $2)::int unanswered FROM whatsapp_messages WHERE direction='out' AND type='template' AND status <> 'failed'`, [contact, last?.at ?? new Date(0)])).rows[0];
      if (sent.them_today) throw new ConflictException('We already wrote to this person in the last 24 hours.');
      if (sent.unanswered >= 2) throw new ConflictException('We wrote to this person twice without an answer, so we wait until they write.');
      if (sent.today >= WHATSAPP_FIRST_PER_DAY) throw new ConflictException(`The limit of ${WHATSAPP_FIRST_PER_DAY} first messages in 24 hours is reached.`);
      if (!k.live) await db.query(`INSERT INTO whatsapp_consents (phone, source, wording, wording_version) VALUES ($1,'invited',$2,'in-writing')`, [contact, invited]);
      row = (await db.query(`INSERT INTO whatsapp_messages (request_id, contact, contact_name, direction, origin, type, body_enc, status, sent_by, at) VALUES ($1,$2,$3,'out','site','template',$4,'sending',$5,clock_timestamp()) RETURNING id`,
        [requestId, contact, values[0].slice(0, 120), encrypt(text), req.user.id])).rows[0];
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK').catch(() => undefined); throw e; } finally { db.release(); }
    await this.deliver(row!.id, contact, { type: 'template', template: { name: template + WHATSAPP_TEMPLATE_SUFFIX, language: { code: 'en' }, components: [{ type: 'body', parameters: values.map((v) => ({ type: 'text', text: v })) }] } });
    await audit(this.db, req.user.id, 'whatsapp_first', 'whatsapp_messages', String(row!.id), { template, ownerApproved, invited: !!invited }, req.ip);
    return { ok: true };
  }

  @Get(':contact')
  async chat(@Param('contact') contact: string) {
    const rows = (await this.db.query(`SELECT id, direction, origin, type, body_enc, status, error, is_stop, at FROM whatsapp_messages WHERE contact=$1 ORDER BY at DESC, id DESC LIMIT 200`, [contactOf(contact)])).rows.reverse();
    return { messages: rows.map(({ body_enc, ...r }) => ({ ...r, text: read(body_enc) })) };
  }

  @Post(':contact/reply') @HttpCode(200)
  async reply(@Param('contact') to: string, @Body() body: unknown, @Req() req: Request & { user: SessionUser }) {
    const contact = contactOf(to); const p = Reply.safeParse(body);
    if (!p.success) throw new BadRequestException('Write a reply of 1 to 4,096 characters.');
    const c = whatsappApiConfig(process.env); if (c.problem) throw new ServiceUnavailableException(c.problem);
    const { text, requestId, ownerApproved } = p.data;
    const last = (await this.db.query(`SELECT at, is_stop FROM whatsapp_messages WHERE contact=$1 AND direction='in' ORDER BY at DESC, id DESC LIMIT 1`, [contact])).rows[0];
    if (!last) throw new ForbiddenException('This person has not written to us, so we cannot write first from here.');
    if (last.is_stop) throw new ForbiddenException('This person asked us to stop.');
    if (Date.now() - +last.at >= WHATSAPP_WINDOW_MS) throw new ForbiddenException('More than 24 hours have passed since their last message, so WhatsApp does not allow a free reply.');
    if (replyNeedsOwnerYes(text) && !ownerApproved) throw new ConflictException('This reply mentions money, payment or a commitment. Get the owner\u2019s yes first, then tick the box.');
    // The row comes first: a second press with the same request id can never send twice.
    const row = (await this.db.query(`INSERT INTO whatsapp_messages (request_id, contact, direction, origin, type, body_enc, status, sent_by, at) VALUES ($1,$2,'out','site','text',$3,'sending',$4,now())
      ON CONFLICT (request_id) DO NOTHING RETURNING id`, [requestId, contact, encrypt(text), req.user.id])).rows[0];
    if (!row) return { ok: true, duplicate: true };
    await this.deliver(row.id, contact, { type: 'text', text: { preview_url: false, body: text } });
    await audit(this.db, req.user.id, 'whatsapp_reply', 'whatsapp_messages', String(row.id), { ownerApproved }, req.ip);
    return { ok: true };
  }
}
