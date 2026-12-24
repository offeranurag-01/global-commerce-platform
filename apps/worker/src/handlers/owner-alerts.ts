/**
 * Instant owner alerts (owner 22 Dec 2026, card "Build instant alerts only"): the owner gets one email, within minutes, for
 * every real buyer or supplier reply to our outreach, every new business RFQ and every new find-it request, with the
 * person's full message and a draft answer. The draft is NEVER sent by this code: the owner reads it, edits it and sends
 * it from info@ (or asks Claude to send it through the owner outbox). Auto-replies (out of office, delivery reports) and our
 * own test requests do not alert. Runs inside A18 every 10 minutes.
 */
import { sendMail, smtpConfig } from '@gacp/db';
import type { AgentContext } from '../context.js';

const MAX_PER_RUN = 25;      // a backlog (first run reads 14 days) arrives over a few runs, not as one burst
const MAX_ATTEMPTS = 3;      // a failing send is retried on the next runs, then given up (it stays in Admin and the daily report)
const AUTO_REPLY = new RegExp([
  'out of (the )?office', '\\bOOO\\b', 'automatic reply', 'auto.?reply', 'autoreply', 'auto.?response', 'away from (the )?office', 'on (annual )?leave', 'vacation',
  'undeliver', 'delivery status', 'returned mail', 'mail delivery',
  // 23 Dec: helpdesk receipts, e.g. "A new ticket has been received [##206114##]".
  'ticket (has been |was )?(received|created|opened|logged)', '(new|your) (support )?(ticket|case|request) (#|no\\.?|number|id:?)\\s*\\[?#?\\d', '\\[#+\\d+#+\\]',
  '\\b(ticket|case|request) (#|id:?)\\s*\\d{3,}', 'we have received your (e-?mail|message|request|enquiry|inquiry)',
  // 24 Dec: DMARC and TLS reports that receiving servers mail back about our domain (e.g. "Report Domain: buysense.online").
  'report domain:', '\\bdmarc\\b', 'tls(-rpt| report)', 'aggregate report',
].join('|'), 'i');
/** 24 Dec: mailboxes that only send machine reports (DMARC, TLS-RPT); their mail is never a buyer or supplier reply. */
const REPORT_SENDER = /^(dmarc|tls-?rpt|tlsrpt|noreply-dmarc|dmarc[-_.]?reports?|rua|ruf)[^@]*@/i;
export function isReportSender(addr: string): boolean { return REPORT_SENDER.test(addr.trim()); }

function decodeQp(s: string): string {
  const bytes: number[] = [];
  const src = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(src.slice(i + 1, i + 3))) { bytes.push(parseInt(src.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...Buffer.from(src[i]!, 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

function decodePart(headers: string, body: string): string {
  const enc = /content-transfer-encoding:\s*([\w-]+)/i.exec(headers)?.[1]?.toLowerCase();
  if (enc === 'base64') { try { return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8'); } catch { return ''; } }
  if (enc === 'quoted-printable') return decodeQp(body);
  return body;
}

function htmlToText(html: string): string {
  return html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

/** The readable text of a raw email (RFC 822 source): the first text/plain part, else the first text/html part as text. */
export function extractPlainText(source: string): string {
  const raw = String(source ?? '').replace(/\r\n/g, '\n');
  const split = (s: string): [string, string] => { const i = s.indexOf('\n\n'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 2)]; };
  const walk = (headers: string, body: string, depth: number): { plain?: string; html?: string } => {
    const unfolded = headers.replace(/\n[ \t]+/g, ' ');
    const type = /content-type:\s*([\w/+-]+)/i.exec(unfolded)?.[1]?.toLowerCase() ?? 'text/plain';
    if (type.startsWith('multipart/') && depth < 5) {
      const boundary = /boundary="?([^";\n]+)"?/i.exec(unfolded)?.[1];
      if (!boundary) return {};
      const out: { plain?: string; html?: string } = {};
      for (const part of body.split(`--${boundary}`).slice(1)) {
        if (part.startsWith('--')) break;
        const [h, b] = split(part.replace(/^\n/, ''));
        const r = walk(h, b, depth + 1);
        out.plain ??= r.plain; out.html ??= r.html;
        if (out.plain) break;
      }
      return out;
    }
    if (/attachment/i.test(/content-disposition:\s*([^\n]+)/i.exec(unfolded)?.[1] ?? '')) return {};
    if (type === 'text/plain') return { plain: decodePart(unfolded, body) };
    if (type === 'text/html') return { html: decodePart(unfolded, body) };
    return {};
  };
  const [h, b] = split(raw);
  const r = walk(h, b, 0);
  return (r.plain ?? (r.html ? htmlToText(r.html) : '')).trim();
}

/** Drops the quoted earlier email (our own outreach) and signatures' trailing whitespace; keeps what the person wrote. */
export function stripQuoted(text: string): string {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const l of lines) {
    if (/^\s*>/.test(l)) continue;
    if (/^\s*(On .{4,200}wrote:|-{2,}\s*Original Message\s*-{2,}|_{5,}|From:\s.+@)/i.test(l)) break;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);
}

const AUTO_BODY = /^(this is an? auto(matic|mated)?|this (e-?mail|message) (is|was) (sent )?auto|auto-?generated|i am (currently )?(out of|away|on (annual |sick |maternity )?(leave|holiday|vacation))|i('m| am) (out of|away from) (the )?office|your (message|e-?mail|request|enquiry|inquiry) has been (received|logged)|thank you for (your )?(e-?mail|message|enquiry|inquiry)[.!,]? (this is an automatic|we have received))/i;
// D22l (24 Dec, Eastland Group NZ): "this email address is not monitored" is an automatic reply, not a supplier response.
const AUTO_SHORT = /(do not reply to this|(e-?mail )?address is (not|no longer) monitored|mailbox is (not|no longer) monitored|ticket (number|no\.?|#|id)|we (will|'ll) (get back|respond|reply) to you (shortly|soon|as soon as|within))/i;
/** 24 Dec: subject, then the start of the body; a short note that is only an acknowledgement or ticket receipt counts too. */
export function isAutoReply(subject: string, body = ''): boolean {
  const b = body.trim();
  return AUTO_REPLY.test(subject) || AUTO_BODY.test(b) || (b.length > 0 && b.length < 400 && AUTO_SHORT.test(b));
}
/**
 * 24 Dec: replies already logged in the last 30 days whose text shows they were automatic (logged before the body check) are
 * taken out of the reply counts; the prospect goes back to "contacted" when it has no other reply. Returns how many were removed.
 */
export async function purgeAutoReplies(db: AgentContext['db']): Promise<number> {
  const rows = (await db.query(`SELECT id, subject, body, to_email FROM outreach_log WHERE direction='in' AND created_at > now() - interval '30 days' LIMIT 500`)).rows;
  let n = 0;
  for (const r of rows) {
    if (!isReportSender(r.to_email ?? '') && !isAutoReply(r.subject ?? '', stripQuoted(r.body ?? ''))) continue;
    const gone = (await db.query(`DELETE FROM outreach_log WHERE id=$1 RETURNING prospect_id, buyer_prospect_id`, [r.id])).rows[0];
    if (!gone) continue;
    n++;
    if (gone.prospect_id) await db.query(`UPDATE partner_prospects SET status='contacted', updated_at=now() WHERE id=$1 AND status='replied' AND NOT EXISTS (SELECT 1 FROM outreach_log WHERE prospect_id=$1 AND direction='in')`, [gone.prospect_id]);
    if (gone.buyer_prospect_id) await db.query(`UPDATE buyer_prospects SET status='contacted', updated_at=now() WHERE id=$1 AND status='replied' AND NOT EXISTS (SELECT 1 FROM outreach_log WHERE buyer_prospect_id=$1 AND direction='in')`, [gone.buyer_prospect_id]);
  }
  return n;
}
/** RFC 3834 and common auto-responder headers in the raw message (Auto-Submitted, X-Autoreply, Precedence: auto_reply). */
export function hasAutoReplyHeaders(raw: string): boolean {
  const head = raw.split(/\r?\n\r?\n/, 1)[0] ?? '';
  return /^auto-submitted:\s*auto-/im.test(head) || /^x-auto(reply|respond|response-suppress:\s*all)/im.test(head) || /^precedence:\s*auto_reply/im.test(head);
}

type Reply = { kind: 'buyer' | 'supplier'; company: string; email: string; subject: string; message: string };
type Request = { kind: 'rfq' | 'find_it'; email: string; company: string | null; request: string; quantity: number | null; maxPrice: number | null; currency: string | null; country: string | null; neededBy: string | null };

/** The draft answer offered to the owner. Plain, honest, no promises beyond what the site already states. */
export function draftReply(r: Reply): string {
  const hello = `Hello ${r.company} team,`;
  if (r.kind === 'buyer') return [hello, '',
    'Thank you for your reply. To get you supplier quotes, could you tell us:', '',
    '- what you need (item, specification or brand),', '- the quantity,', '- the delivery country and city,', '- when you need it by.', '',
    'We start searching suppliers worldwide right away and send you what we have found within 24-48 hours (a search update, not a quote); supplier quotes follow as suppliers reply. It is free for buyers: you pay only if you decide to buy.', '',
    'You can also post the request here: https://buysense.online/business/rfq', '', 'Best regards,', 'BuySense team'].join('\n');
  return [hello, '',
    'Thank you for your reply. To match you with buyer enquiries, could you send:', '',
    '- your main products and price list (or a link to it),', '- minimum order quantity,', '- lead time and the countries you ship to.', '',
    'Registering is free: https://buysense.online/supplier/register . Our fee is agreed with you project by project, before you quote.', '',
    'Best regards,', 'BuySense team'].join('\n');
}

export function draftRequestReply(r: Request): string {
  const what = r.request.slice(0, 200);
  if (r.kind === 'find_it') return ['Hello,', '',
    `Thank you for asking us to find "${what}". We are looking now and will email you the first options within 24 hours.`, '',
    'If you have a preferred brand, size, colour or budget, just reply and we will use it.', '', 'Best regards,', 'BuySense team'].join('\n');
  return [`Hello${r.company ? ` ${r.company} team` : ''},`, '',
    `Thank you for your request for ${r.quantity ? `${r.quantity} x ` : ''}"${what}"${r.country ? ` delivered to ${r.country}` : ''}.`, '',
    'We have started searching suppliers worldwide and will send you what we have found within 24-48 hours (a search update, not a quote); supplier quotes follow as suppliers reply, compared by total delivered cost.', '',
    'To make the quotes exact, could you confirm the specification, any certifications needed and your delivery deadline?', '',
    'Best regards,', 'BuySense team'].join('\n');
}

function ownerAddress(env: AgentContext['env']): string { return (env.OWNER_REPORT_EMAIL ?? env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim(); }

function ownAddresses(env: AgentContext['env']): string[] {
  return [env.ADMIN_BOOTSTRAP_EMAIL, env.OWNER_REPORT_EMAIL].filter(Boolean).map((e) => String(e).trim().toLowerCase());
}

async function due(ctx: AgentContext, key: string): Promise<boolean> {
  const r = (await ctx.db.query(`SELECT count(*) FILTER (WHERE status='sent')::int sent, count(*)::int tries FROM email_log WHERE kind='owner_alert' AND related_id=$1`, [key])).rows[0];
  return r.sent === 0 && r.tries < MAX_ATTEMPTS;
}

async function send(ctx: AgentContext, key: string, subject: string, text: string): Promise<boolean> {
  const to = ownerAddress(ctx.env);
  if (!to) return false;
  const r = await sendMail(ctx.db, ctx.env, { kind: 'owner_alert', to, subject, text, relatedId: key });
  return r.status === 'sent';
}

/** Replies logged by A18 in the last 3 days that the owner has not been alerted about yet. */
export async function alertNewReplies(ctx: AgentContext): Promise<{ sent: number; skippedAuto: number }> {
  if (!smtpConfig(ctx.env) || !ownerAddress(ctx.env)) return { sent: 0, skippedAuto: 0 };
  const rows = (await ctx.db.query(`SELECT l.id, l.subject, l.body, l.to_email, l.buyer_prospect_id IS NOT NULL is_buyer,
        coalesce(b.name, p.name) company, coalesce(b.website, p.website) website, coalesce(b.country_code, p.country_code) country
      FROM outreach_log l LEFT JOIN buyer_prospects b ON b.id=l.buyer_prospect_id LEFT JOIN partner_prospects p ON p.id=l.prospect_id
      WHERE l.direction='in' AND l.created_at > now() - interval '3 days' AND l.to_email IS NOT NULL
      ORDER BY l.created_at LIMIT 200`)).rows;
  let sent = 0, skippedAuto = 0;
  for (const r of rows) {
    if (sent >= MAX_PER_RUN) break;
    const key = `reply:${r.id}`;
    if (!(await due(ctx, key))) continue;
    const message = stripQuoted(r.body ?? '');
    if (isAutoReply(r.subject ?? '', message)) { skippedAuto++; continue; }
    const reply: Reply = { kind: r.is_buyer ? 'buyer' : 'supplier', company: r.company ?? r.to_email, email: r.to_email, subject: r.subject ?? '', message };
    const text = [`**${reply.kind === 'buyer' ? 'A buyer' : 'A supplier'} replied to our outreach.**`, '',
      `- **Company:** ${reply.company}${r.website ? ` (${r.website})` : ''}${r.country ? `, ${r.country}` : ''}`,
      `- **From:** ${reply.email}`, `- **Subject:** ${reply.subject || '(none)'}`, '',
      '**Their message:**', '', message || '(The message text could not be read. Open it in the info@ mailbox.)', '',
      '**Draft answer (not sent; edit and send it from info@buysense.online):**', '',
      draftReply(reply)].join('\n');
    if (await send(ctx, key, `${reply.kind === 'buyer' ? 'Buyer' : 'Supplier'} reply: ${reply.company}`.slice(0, 150), text)) sent++;
  }
  return { sent, skippedAuto };
}

/** Business RFQs and find-it requests confirmed in the last 2 days, or posted 30+ minutes ago and never confirmed, that the owner has not been alerted about yet. */
export async function alertNewRequests(ctx: AgentContext): Promise<{ sent: number }> {
  if (!smtpConfig(ctx.env) || !ownerAddress(ctx.env)) return { sent: 0 };
  const own = ownAddresses(ctx.env);
  const rows = (await ctx.db.query(`SELECT r.id, r.kind, r.source, r.email, r.company, r.request_text, r.quantity, r.max_price::float max_price, r.currency_code,
        r.country_code, r.needed_by::text needed_by, r.details, r.confirmed_at IS NOT NULL confirmed
      FROM shopping_requests r
      WHERE ((r.confirmed_at IS NOT NULL AND r.confirmed_at > now() - interval '2 days')
          -- 23 Dec: a buyer who never clicks the confirm link (email in spam, or simply missed) is still a real enquiry;
          -- tell the owner after 30 minutes instead of never.
          OR (r.confirmed_at IS NULL AND r.created_at > now() - interval '2 days' AND r.created_at < now() - interval '30 minutes'))
        AND lower(r.email) NOT LIKE '%@buysense.online' AND NOT (lower(r.email) = ANY($1::text[]))
      ORDER BY coalesce(r.confirmed_at, r.created_at) LIMIT 100`, [own])).rows;
  let sent = 0;
  for (const r of rows) {
    if (sent >= MAX_PER_RUN) break;
    const key = r.confirmed ? `request:${r.id}` : `request-unconfirmed:${r.id}`;
    if (!(await due(ctx, key))) continue;
    const req: Request = { kind: r.kind === 'business' ? 'rfq' : 'find_it', email: r.email, company: r.company, request: r.request_text, quantity: r.quantity,
      maxPrice: r.max_price, currency: r.currency_code, country: r.country_code, neededBy: r.needed_by };
    const label = req.kind === 'rfq' ? 'New business RFQ' : r.source === 'empty_search' ? 'New find-it request (from a search with no results)' : 'New find-it request';
    const unconfirmed = !r.confirmed;
    const text = [`**${label}${unconfirmed ? ' (NOT confirmed yet)' : ''}.**`, '',
      ...(unconfirmed ? ['The buyer posted this but has not clicked the confirmation link we emailed (it may be in their spam folder). Nothing automatic is sent until they confirm, so a personal answer from info@ matters more here.', ''] : []),
      `- **From:** ${r.email}${r.company ? ` (${r.company})` : ''}`,
      `- **Wants:** ${r.request_text}`,
      ...(r.quantity ? [`- **Quantity:** ${r.quantity}`] : []),
      ...(r.max_price ? [`- **Budget:** up to ${r.max_price} ${r.currency_code}${req.kind === 'rfq' ? ' per unit' : ''}`] : []),
      ...(r.country_code ? [`- **Deliver to:** ${r.country_code}`] : []),
      ...(r.needed_by ? [`- **Needed by:** ${r.needed_by}`] : []),
      ...(r.details ? ['', `**Details:** ${String(r.details).slice(0, 1500)}`] : []), '',
      req.kind === 'rfq' ? 'The site already sent the first answer it could find automatically. Set our fee in Admin → Procurement so suppliers can quote.'
        : 'The site is already searching and will email matches automatically.', '',
      '**Draft personal answer (not sent; edit and send it from info@buysense.online):**', '',
      draftRequestReply(req)].join('\n');
    if (await send(ctx, key, `${label.replace(/ \(.*\)$/, '')}${unconfirmed ? ' (not confirmed)' : ''}: ${String(r.request_text).slice(0, 80)}`, text)) sent++;
  }
  return { sent };
}
