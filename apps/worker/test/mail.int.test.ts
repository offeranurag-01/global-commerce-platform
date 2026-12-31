/** Email sending (S18, S19) with a stand-in SMTP transport, and price alerts A45. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, sendMail, setMailTransportForTests, checkMailDns, smtpConfig } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const SMTP = { SMTP_USER: 'info@example.test', SMTP_PASSWORD: 'p@ss-secret', MAIL_DAILY_LIMIT: '3', SITE_URL: 'https://shop.example' };
let db: pg.Pool; const sent: any[] = []; let fail = false;
const run = (code: string, env: Record<string, string>) => processJob(db, { DATABASE_URL: DB, ...env }, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { if (fail) throw new Error('535 auth failed for p@ss-secret'); sent.push(m); return { messageId: `id-${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('mail sender', () => {
  it('defaults to Hostinger SMTP over SSL and needs user and password', () => {
    expect(smtpConfig({})).toBeNull();
    expect(smtpConfig(SMTP)).toMatchObject({ host: 'smtp.hostinger.com', port: 465, secure: true, from: 'Team BuySense <info@example.test>' });
    expect(smtpConfig({ ...SMTP, SMTP_PORT: '587' })!.secure).toBe(false);
  });
  it('logs every attempt, hides the password in errors, and enforces the daily limit', async () => {
    expect((await sendMail(db, {}, { kind: 'selftest', to: 'a@example.test', subject: 's', text: 't' })).status).toBe('skipped');
    fail = true;
    const f = await sendMail(db, SMTP, { kind: 'selftest', to: 'a@example.test', subject: 's', text: 't' });
    expect(f).toMatchObject({ status: 'failed' }); expect((f as any).error).not.toContain('p@ss-secret');
    fail = false;
    for (let i = 0; i < 3; i++) expect((await sendMail(db, SMTP, { kind: 'selftest', to: 'a@example.test', subject: 'line\nbreak', text: 't' })).status).toBe('sent');
    expect(sent[0].subject).toBe('line break');
    expect(await sendMail(db, SMTP, { kind: 'selftest', to: 'a@example.test', subject: 's', text: 't' })).toEqual({ status: 'skipped', error: 'daily send limit reached' });
    expect((await db.query(`SELECT status, count(*)::int n FROM email_log GROUP BY 1 ORDER BY 1`)).rows).toEqual([{ status: 'failed', n: 1 }, { status: 'sent', n: 3 }, { status: 'skipped', n: 2 }]);
    await db.query(`DELETE FROM email_log`);
  });
  it('29 Dec: outreach and hand emails whose subject starts with "Buy" are not sent (spam score), marked failed so A37 never marks the buyer unsuitable', async () => {
    for (const subject of ['BuySense: suppliers for you', 'Re: Buyer enquiry', 'Fwd: Buying office', '  buy now'])
      expect((await sendMail(db, SMTP, { kind: 'owner_message', to: 'a@example.test', subject, text: 't' })).status).toBe('failed');
    expect((await sendMail(db, SMTP, { kind: 'buyer_outreach', to: 'a@example.test', subject: 'Buyers for your valves', text: 't' })).status).toBe('failed');
    expect((await sendMail(db, SMTP, { kind: 'owner_message', to: 'a@example.test', subject: '534 aluminium plates: two questions (from BuySense)', text: 't' })).status).toBe('sent');
    expect((await sendMail(db, SMTP, { kind: 'owner_report', to: 'a@example.test', subject: 'BuySense test', text: 't' })).status).toBe('sent'); // only the owner gets it
    expect((await db.query(`SELECT count(*)::int n FROM email_log WHERE status='skipped' AND error LIKE 'subject starts with%'`)).rows[0].n).toBe(5);
    await db.query(`DELETE FROM email_log`);
  });
  it('checks SPF, DKIM and DMARC records', async () => {
    const r = { resolveTxt: async (n: string) => n === 'example.test' ? [['v=spf1 include:_spf.mail.hostinger.com ~all']] : n === '_dmarc.example.test' ? [['v=DMARC1; p=none']] : [],
      resolveCname: async (n: string) => n.startsWith('hostingermail-a.') ? ['hostingermail-a.dkim.mail.hostinger.com'] : [], resolveMx: async () => [{ exchange: 'mx1.hostinger.com', priority: 5 }] };
    expect(await checkMailDns('example.test', r as any)).toMatchObject({ ok: true, dkimSelectors: ['hostingermail-a'], mx: ['mx1.hostinger.com'] });
    const none = { resolveTxt: async () => [], resolveCname: async () => { throw new Error('ENODATA'); }, resolveMx: async () => [] };
    expect(await checkMailDns('example.test', none as any)).toMatchObject({ ok: false, spf: null, dmarc: null, dkimSelectors: [] });
  });
});

describe('A45 price alerts', () => {
  it('emails only confirmed alerts that are hit, with a stop link, at most once a day', async () => {
    const pid = (await db.query(`INSERT INTO products (slug, title, product_type, status) VALUES ('kettle','Steel kettle','physical','active') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id, tracked_url) VALUES ($1,'affiliate','GB','GBP',25,'active','m','k1','https://m.example/k')`, [pid]);
    await db.query(`INSERT INTO price_alerts (email, product_id, kind, target_price, active, confirmed_at, stop_token) VALUES
      ('yes@example.test',$1,'price_drop',30,true,now(),'stoptoken-aaaaaaaaaaaaaaaaaaaa'),
      ('unconfirmed@example.test',$1,'price_drop',30,true,NULL,'stoptoken-bbbbbbbbbbbbbbbbbbbb'),
      ('notyet@example.test',$1,'price_drop',20,true,now(),'stoptoken-cccccccccccccccccccc')`, [pid]);
    sent.length = 0;
    expect(await run('A45', {})).toMatchObject({ emailsSent: 0, emailsSkipped: 1, emailDelivery: 'awaiting SMTP_USER / SMTP_PASSWORD' });
    const r = await run('A45', SMTP);
    expect(r).toMatchObject({ emailsSent: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'yes@example.test', subject: 'Price drop: Steel kettle is now 25 GBP' });
    expect(sent[0].text).toContain('https://shop.example/api/alerts/stop?token=stoptoken-aaaaaaaaaaaaaaaaaaaa');
    expect(sent[0].headers['List-Unsubscribe']).toBe('<https://shop.example/api/alerts/stop?token=stoptoken-aaaaaaaaaaaaaaaaaaaa>');
    expect((await run('A45', SMTP)).emailsSent).toBe(0);
  });
});

describe('A60 daily owner email scorecard (rectification checklist 11)', () => {
  it('lists every section 11 metric from recorded data, with n/a where nothing is tracked', async () => {
    sent.length = 0;
    await db.query(`INSERT INTO search_history (query, results, searched_at) VALUES ('Mini Projector', 0, now() - interval '24 hours'), ('mini projector', 0, now() - interval '24 hours'), ('gift for her', 0, now() - interval '24 hours')`);
    await db.query(`INSERT INTO product_gaps (keyword, searches, status, attempts) VALUES ('mini projector', 2, 'not_found', 3)`);
    // A paid order yesterday with a recorded line cost, and a test order that must never count.
    const prod = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance) VALUES ('cm-mug','Margin mug','physical','active','{}') RETURNING id`)).rows[0].id;
    const off = (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id)
      VALUES ($1,'dropship','US','USD',20,'active','in_stock','s','cm1') RETURNING id`, [prod])).rows[0].id;
    for (const synthetic of [false, true]) {
      const o = (await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, is_synthetic, paid_at)
        VALUES ('b@example.test','US','USD',40,40,'paid',$1,$2, now() - interval '24 hours') RETURNING id`, [`cm-${synthetic}`, synthetic])).rows[0].id;
      await db.query(`INSERT INTO order_items (order_id, offer_id, quantity, unit_price, unit_cost) VALUES ($1,$2,2,20,13.28)`, [o, off]);
    }
    const r = await run('A60', { SMTP_USER: 'info@example.test', SMTP_PASSWORD: 'x', MAIL_DAILY_LIMIT: '50', OWNER_REPORT_EMAIL: 'owner@example.test' });
    expect(r.emailed).toBe('sent');
    const text = sent.find((m) => m.to === 'owner@example.test')?.text as string;
    expect(text).toContain('SCORECARD');
    for (const k of ['Genuine visits', 'zero results', 'Purchase-ready products', 'checkout completion', 'Affiliate clicks', 'Direct sales', 'AI cost', 'CAC', 'Operating profit', 'Agent tasks completed'])
      expect(text).toContain(k);
    expect(text).toContain('n/a until tracked');
    expect(text).toContain('ORDERS yesterday: 1 order(s), revenue USD 40.00, contribution margin USD 13.44 (34%)');
    expect(text).toMatch(/paid USD 40\.00, est\. cost USD 26\.56, margin USD 13\.44/);
    expect(text).toContain('Unsuccessful searches (top 10)');
    expect(text).toContain('"mini projector" x2: no US supplier match after 3 tries');
    expect(text).toContain('"gift for her" x1: not picked up yet');
    expect(text).toContain('NEW CHANNELS AND EARNING IDEAS TESTED, AND WHAT WORKED:');
  });
});
