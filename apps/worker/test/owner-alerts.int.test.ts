/** Instant owner alerts (owner 22 Dec 2026, card "Build instant alerts only"). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { AGENTS } from '@gacp/core';
import { makeContext } from '../src/context.js';
import { extractPlainText, stripQuoted, isAutoReply, alertNewReplies, alertNewRequests, draftReply } from '../src/handlers/owner-alerts.js';
import { recordBuyerReply } from '../src/handlers/buyer-outreach.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', OWNER_REPORT_EMAIL: 'owner@example.test', ADMIN_BOOTSTRAP_EMAIL: 'admin@example.test' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = () => makeContext(db, AGENTS.find((a) => a.code === 'A18')!, 'run-alerts', env, {} as never);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('owner alerts', () => {
  it('reads the text of a raw email and drops the quoted outreach', () => {
    const src = ['From: Jane <jane@acme.test>', 'Subject: Re: sourcing', 'Content-Type: multipart/alternative; boundary="b1"', '', '--b1',
      'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '',
      'We need 500 office chairs for Dallas, caf=C3=A9 too.=', ' Budget is $80 each.', '', 'On Mon, 21 Dec 2026, BuySense wrote:', '> Hello Acme team', '--b1',
      'Content-Type: text/html', '', '<p>html</p>', '--b1--'].join('\r\n');
    const text = stripQuoted(extractPlainText(src));
    expect(text).toBe('We need 500 office chairs for Dallas, café too. Budget is $80 each.');
    const b64 = ['Content-Type: text/plain', 'Content-Transfer-Encoding: base64', '', Buffer.from('Send prices please').toString('base64')].join('\n');
    expect(extractPlainText(b64)).toBe('Send prices please');
    expect(extractPlainText(['Content-Type: text/html', '', '<div>Hi<br>there</div>'].join('\n'))).toBe('Hi\nthere');
    expect(isAutoReply('Automatic reply: Re: sourcing')).toBe(true);
    expect(isAutoReply('Re: sourcing', 'I am out of the office until 4 January')).toBe(true);
    expect(isAutoReply('Re: sourcing', 'We need chairs')).toBe(false);
    // 23 Dec: the two "buyer replies" in Admin were a helpdesk receipt and an OOO.
    expect(isAutoReply('A new ticket has been received [##206114##] "Send us one invoice: we find it cheaper"')).toBe(true);
    expect(isAutoReply("Robin's OOO Re: Free sourcing pilot: supplier quotes within 72 hours")).toBe(true);
    expect(isAutoReply('Your request #48211 has been received')).toBe(true);
    expect(isAutoReply('Re: your request 50 units of paper')).toBe(false);
    expect(isAutoReply('Re: Free sourcing pilot')).toBe(false);
    expect(isAutoReply('Not interested')).toBe(false);
    expect(draftReply({ kind: 'buyer', company: 'Acme', email: 'a@acme.test', subject: '', message: '' })).toMatch(/^Hello Acme team,[\s\S]*within 24-48 hours/);
  });

  it('emails the owner once per real reply with the message and a draft, skipping auto-replies', async () => {
    const add = (host: string) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, status, last_contacted_at)
      VALUES ($1,$2,$1,'US','office',$3,'site','test','contacted',now()) RETURNING id`, [host, `https://${host}`, `info@${host}`]);
    await add('acme.test'); await add('away.test');
    expect(await recordBuyerReply(db, 'info@acme.test', 'Re: sourcing')).toBe(true);
    expect(await recordBuyerReply(db, 'info@away.test', 'Automatic reply: sourcing')).toBe(true);
    await db.query(`UPDATE outreach_log SET body='We need 500 office chairs.' WHERE to_email='info@acme.test'`);
    sent.length = 0;
    expect(await alertNewReplies(ctx())).toEqual({ sent: 1, skippedAuto: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('owner@example.test');
    expect(sent[0].subject).toBe('Buyer reply: acme.test');
    expect(sent[0].text).toContain('We need 500 office chairs.');
    expect(sent[0].text).toContain('Draft answer (not sent');
    expect(sent[0].replyTo).toBeUndefined();
    expect((await alertNewReplies(ctx())).sent).toBe(0); // never twice
  });

  it('emails the owner for new RFQs and find-it requests, not for our own tests', async () => {
    const ins = (email: string, kind: string, source: string, text: string) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, source, active, confirmed_at, expires_at, company)
      VALUES ($1,$2,'x',50,'USD','US',$3,$4,$5,$6,$7,true,now(),now() + interval '30 days',$8)`,
      [email, text, `c${Math.random()}`, `s${Math.random()}`, kind, kind === 'business' ? 200 : null, source, kind === 'business' ? 'Bolt Ltd' : null]);
    await ins('buyer@bolt.test', 'business', 'site', 'M8 stainless bolts');
    await ins('shopper@mail.test', 'personal', 'empty_search', 'blue yoga mat');
    await ins('admin@example.test', 'business', 'site', 'test request');
    await ins('qa@buysense.online', 'personal', 'site', 'test request 2');
    sent.length = 0;
    expect(await alertNewRequests(ctx())).toEqual({ sent: 2 });
    expect(sent.map((m) => m.subject).sort()).toEqual(['New business RFQ: M8 stainless bolts', 'New find-it request: blue yoga mat']);
    const rfq = sent.find((m) => m.subject.startsWith('New business RFQ'));
    expect(rfq.text).toMatch(/Quantity:\**\s*200/);
    expect(rfq.text).toContain('Hello Bolt Ltd team');
    expect((await alertNewRequests(ctx())).sent).toBe(0);
  });

  it('tells the owner about an RFQ the buyer never confirmed, after 30 minutes, once', async () => {
    const ins = (email: string, ageMin: number) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind, quantity, active, expires_at, created_at)
      VALUES ($1,'PVC pipes 110 mm','x',4,'USD',$2,$3,'business',900,true,now() + interval '30 days', now() - make_interval(mins => $4))`, [email, `c${Math.random()}`, `s${Math.random()}`, ageMin]);
    await ins('fresh@pipes.test', 5);       // too new: they may still click the link
    await ins('late@pipes.test', 45);       // never confirmed: owner must still hear
    sent.length = 0;
    expect(await alertNewRequests(ctx())).toEqual({ sent: 1 });
    expect(sent[0].subject).toBe('New business RFQ (not confirmed): PVC pipes 110 mm');
    expect(sent[0].text).toContain('NOT confirmed yet');
    expect(sent[0].text).toContain('late@pipes.test');
    expect((await alertNewRequests(ctx())).sent).toBe(0);
    // once they do confirm, the normal alert follows
    await db.query(`UPDATE shopping_requests SET confirmed_at=now() WHERE email='late@pipes.test'`);
    sent.length = 0;
    expect(await alertNewRequests(ctx())).toEqual({ sent: 1 });
    expect(sent[0].subject).toBe('New business RFQ: PVC pipes 110 mm');
  });

  it('does nothing without an owner address', async () => {
    const { OWNER_REPORT_EMAIL, ADMIN_BOOTSTRAP_EMAIL, ...none } = env;
    const c = makeContext(db, AGENTS.find((a) => a.code === 'A18')!, 'run-none', none, {} as never);
    expect(await alertNewRequests(c)).toEqual({ sent: 0 });
  });
});
