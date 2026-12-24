/** A08, A13, A16, A18 (started 15 Dec 2026). Stubbed fetch and IMAP. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const mail = vi.hoisted(() => ({ messages: [] as any[], fetchArgs: [] as any[], sources: {} as Record<string, string> }));
vi.mock('imapflow', () => ({
  ImapFlow: class {
    constructor(public opts: any) {}
    async connect() { if (this.opts.auth.pass !== 'mailpass') throw new Error('auth failed'); }
    async getMailboxLock() { return { release() {} }; }
    async *fetch(range: unknown, query: unknown, o: unknown) { mail.fetchArgs.push([range, query, o]); for (const m of mail.messages) yield m; }
    async fetchOne(uid: string) { return mail.sources[uid] ? { source: Buffer.from(mail.sources[uid]) } : null; }
    async logout() {}
  },
}));

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, DISCOVERY_MARKET: 'US', AWIN_API_TOKEN: 'awtok', AFF_AWIN: '3186699', ADMITAD_CLIENT_ID: 'cid', ADMITAD_CLIENT_SECRET: 'sec', ADMITAD_WEBSITE_ID: '3035485', SMTP_USER: 'info@buysense.online', SMTP_PASSWORD: 'mailpass' };
let db: pg.Pool;
const run = (code: string, e = env) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input));
    const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (u.hostname === 'img.example') {
      if (u.pathname === '/gone.jpg') return new Response('', { status: 404 });
      if (u.pathname === '/page.jpg') return new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
      if (u.pathname === '/slow.jpg') throw new Error('timeout');
      return new Response('xx', { status: 206, headers: { 'content-type': 'image/jpeg' } });
    }
    if (u.hostname === 'api.awin.com') {
      expect((init?.headers as any).Authorization).toBe('Bearer awtok');
      expect(u.searchParams.get('relationship')).toBe('notjoined');
      return json([{ id: 7001, name: 'US Garden Co', primaryRegion: { countryCode: 'US' }, primarySector: 'Home & Garden' }, { id: 7002, name: 'Finance Ltd', primaryRegion: { countryCode: 'US' }, primarySector: 'Finance' }]);
    }
    if (u.hostname === 'api.admitad.com') {
      if (u.pathname === '/token/') return json({ access_token: 'acc', expires_in: 600 });
      if (u.pathname === '/websites/v2/') return json({ results: [{ id: 3035485, name: 'BUYSENSE', site_url: 'https://buysense.online', status: 'active' }] });
      if (u.pathname === '/advcampaigns/website/3035485/') return json({ results: [
        { id: 1, name: 'Joined Shop', connected: true, connection_status: 'active', regions: [{ region: 'US' }] },
        { id: 2, name: 'US Fashion', connected: false, connection_status: null, regions: [{ region: 'US' }] },
        { id: 3, name: 'RU Only', connected: false, regions: [{ region: 'RU' }] }] });
    }
    return json({}, 404);
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

async function product(slug: string, extra = '') {
  return (await db.query(`INSERT INTO products (slug, title, product_type, status${extra ? ', deal_pct' : ''}) VALUES ($1, $1, 'physical', 'active'${extra ? `, ${extra}` : ''}) RETURNING id`, [slug])).rows[0].id as string;
}

describe('idle agents started 15 Dec', () => {
  it('A08 scores price spread between partner offers and real deals; A09 can use it', async () => {
    const a = await product('two-offers'); const b = await product('deal', '15'); const c = await product('single');
    for (const [pid, price, src] of [[a, 100, 'm1'], [a, 90, 'm2'], [c, 50, 'm3']] as const)
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id) VALUES ($1,'affiliate','US','USD',$2,'active',$3,$3)`, [pid, price, src]);
    const r = await run('A08');
    expect(r.result ?? r).toMatchObject({ updated: 2, productsWithCompetitiveData: 2 });
    const rows = Object.fromEntries((await db.query(`SELECT slug, competitive_position::float v FROM products`)).rows.map((x) => [x.slug, x.v]));
    expect(rows).toEqual({ 'two-offers': 0.5, deal: 0.5, single: null });
    const again = await run('A08');
    expect((again.result ?? again).updated).toBe(0);
  });

  it('A13 removes dead image links, keeps good ones and fills alt text', async () => {
    const p = await product('img-prod');
    for (const f of ['ok.jpg', 'gone.jpg', 'page.jpg', 'slow.jpg'])
      await db.query(`INSERT INTO product_images (product_id, url, usage_rights) VALUES ($1, $2, 'feed licence')`, [p, `https://img.example/${f}`]);
    const r = await run('A13'); const out = r.result ?? r;
    expect(out).toMatchObject({ checked: 4, ok: 1, removedDead: 2, unreachable: 1, altTextFilled: 4 });
    const left = (await db.query(`SELECT url, alt_text, check_status FROM product_images ORDER BY url`)).rows;
    expect(left.map((x) => x.url)).toEqual(['https://img.example/ok.jpg', 'https://img.example/slow.jpg']);
    expect(left[0]).toMatchObject({ alt_text: 'img-prod', check_status: 'ok' });
  });

  it('A16 lists US programmes not yet joined, retail first, as one owner action', async () => {
    const r = await run('A16', { ...env, AUTOMATIC_APPLICATIONS_ENABLED: 'false' }); const out = r.result ?? r;
    expect(out).toMatchObject({ market: 'US', candidates: 3, listed: 3, notes: [] });
    const oa = (await db.query(`SELECT kind, title, reason FROM owner_actions WHERE title LIKE '%affiliate programmes you can join%'`)).rows;
    expect(oa).toHaveLength(1);
    expect(oa[0].reason.split('\n')[0]).toMatch(/US Garden Co|US Fashion/);
    expect(oa[0].reason).not.toContain('Joined Shop'); expect(oa[0].reason).not.toContain('RU Only');
    expect((await db.query(`SELECT count(*)::int n FROM affiliate_programmes WHERE name IN ('US Garden Co','US Fashion')`)).rows[0].n).toBe(0);
  });

  it('A18 turns partner emails into owner actions from sender and subject only, and is skipped without the mailbox password', async () => {
    mail.messages = [
      { uid: 10, envelope: { from: [{ address: 'noreply@awin.com', name: 'Awin' }], subject: 'Congratulations, you have been approved by US Garden Co', messageId: '<a@awin>', date: new Date('2026-12-15') } },
      { uid: 11, envelope: { from: [{ address: 'friend@example.com' }], subject: 'You are approved!', messageId: '<b@x>' } },
      { uid: 12, envelope: { from: [{ address: 'associates@amazon.com' }], subject: 'Action required: complete your tax interview', messageId: '<c@amz>' } },
    ];
    const r = await run('A18'); const out = r.result ?? r;
    expect(out).toMatchObject({ emailsChecked: 3, partnerEmailsFlagged: 2 });
    const oa = (await db.query(`SELECT kind, urgency, title FROM owner_actions WHERE title LIKE 'Awin email%' OR title LIKE 'Amazon email%' ORDER BY title`)).rows;
    expect(oa).toEqual([{ kind: 'credentials', urgency: 'urgent', title: 'Amazon email (needs action): Action required: complete your tax interview' },
      { kind: 'other', urgency: 'normal', title: 'Awin email (approved?): Congratulations, you have been approved by US Garden Co' }]);
    // second run continues after the last UID
    mail.messages = []; await run('A18');
    expect(mail.fetchArgs.at(-1)).toEqual(['13:*', { envelope: true, uid: true }, { uid: true }]);
    // 22 Dec: a mailer-daemon report for one of our outreach recipients suppresses that address
    await db.query(`INSERT INTO outreach_log (direction, subject, status, created_by, to_email) VALUES ('out','Hi','sent','A37','gone@deadco.example')`);
    mail.messages = [{ uid: 20, envelope: { from: [{ address: 'MAILER-DAEMON@mx.hostinger.com' }], subject: 'Undelivered Mail Returned to Sender', messageId: '<d@mx>' } }];
    mail.sources['20'] = 'Final-Recipient: rfc822; gone@deadco.example\r\nAction: failed\r\nStatus: 5.1.1\r\n';
    const b = await run('A18'); expect(b.result ?? b).toMatchObject({ bounces: 1 });
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='gone@deadco.example'`)).rows[0]?.reason).toBe('bounce');
    // 24 Dec: a report from a sender that isn't mailer-daemon/postmaster is read by its name or subject; a reply is not
    await db.query(`INSERT INTO outreach_log (direction, subject, status, created_by, to_email) VALUES ('out','Hi','sent','A37','gone2@deadco2.example')`);
    mail.messages = [{ uid: 21, envelope: { from: [{ address: 'noreply@relay.example', name: 'Mail Delivery Subsystem' }], subject: 'Delivery Status Notification (Failure)', messageId: '<d2@mx>' } }];
    mail.sources['21'] = 'From: Mail Delivery Subsystem <noreply@relay.example>\r\n\r\nAddress not found. Your message wasn\'t delivered to gone2@deadco2.example because the domain deadco2.example couldn\'t be found.\r\n';
    const b2 = await run('A18'); expect(b2.result ?? b2).toMatchObject({ bounces: 1 });
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='gone2@deadco2.example'`)).rows[0]?.reason).toBe('bounce');
    const { SMTP_PASSWORD, ...noMail } = env;
    const s = await run('A18', noMail);
    expect(JSON.stringify(s)).toMatch(/SMTP_PASSWORD/);
  });
});
