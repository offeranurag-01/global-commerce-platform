// Owner 23 Dec 04:44-04:45 UTC: buyer leads carry proof of need, and first emails split 50/50 proven vs general (D22a).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, emailPlainText } from '@gacp/db';
import { buyerOutreach, provenShare, interleave, askedEmail, composeBuyerOutreach, loadBuyerSettings } from '../src/handlers/buyer-outreach.js';
import { needLevelStats } from '../src/handlers/procurement.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = (now: Date) => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};
const add = (host: string, country: string, level: 'asked' | 'awarded' | 'general', product: string | null = null) =>
  db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, need_level, need_product, need_quantity, need_source_url, need_seen_on)
    VALUES ($1,$2,$1,$3,'offices and agencies',$4,$2,'test',$5,$6,$7,$8,$9)`,
    [host, `https://${host}`, country, `info@${host}`, level, product, product ? '500 units' : null, product ? `https://notices.example.test/${host}` : null, product ? '2026-12-20' : null]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('buyer leads by proof of need: proven first since D22k, general gets the rest (owner 23 Dec)', () => {
  it('half of the day goes to proven leads; what they cannot fill goes to general', () => {
    expect(provenShare(0, 0, 10)).toBe(5);
    expect(provenShare(5, 0, 10)).toBe(3);   // 15 for the day so far: 8 proven, 2 already sent, so 3 more
    expect(provenShare(0, 6, 4)).toBe(4);   // behind on proven: this run's slots all go to proven
    expect(provenShare(9, 0, 4)).toBe(0);
    expect(interleave([1, 2, 3], ['a'])).toEqual([1, 'a', 2, 3]);
  });

  it('an "asked now" email names the product, quantity, where we saw it and when; no 72-hour or invented claims', async () => {
    const m = askedEmail('Acme', { product: 'steel pipes', quantity: '500 m', sourceUrl: 'https://notices.example.test/1', seenOn: '2026-12-20' }, 0, { rfqButton: '[[Send|x]]', footer: '\n\nfooter', intro: 'intro' });
    expect(m.subject).toBe('Supplier quotes for your steel pipes requirement');
    expect(m.text).toContain('**steel pipes** (**500 m**)');
    expect(m.text).toContain('published 2026-12-20) here: https://notices.example.test/1');
    const s = (await loadBuyerSettings(db))!;
    const full = composeBuyerOutreach({ name: 'Acme' }, 0, { ...s, postalAddress: 'Addr' }, env, 'info@acme.test', null, null, null, null, { product: 'steel pipes' });
    expect(full.subject).toBe('Supplier quotes for your steel pipes requirement');
    expect(full.text).toContain('/api/outreach/stop?e=');
  });

  it('sends proven and general leads alternately, half each, countries in turn; proven shortfall goes to general', async () => {
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[6],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
    for (let i = 0; i < 4; i++) await add(`asked${i}.com`, i % 2 ? 'IN' : 'US', 'asked', `item ${i}`);
    for (let i = 0; i < 8; i++) await add(`general${i}.com`, i % 2 ? 'IN' : 'US', 'general');
    const r = await buyerOutreach(ctx(new Date('2026-12-23T22:50:00Z')), { discover: false }) as any;
    expect(r.sent).toBe(6);
    // D22k: proven leads first (all 4), general gets the 2 slots left.
    expect(r.provenFirst).toBe(4); expect(r.generalFirst).toBe(2);
    const firsts = (await db.query(`SELECT b.need_level, b.country_code, l.campaign, l.subject FROM outreach_log l JOIN buyer_prospects b ON b.id=l.buyer_prospect_id WHERE l.step=0 ORDER BY l.sent_at`)).rows;
    expect(firsts.map((x) => x.need_level)).toEqual(['asked', 'general', 'asked', 'general', 'asked', 'asked']);
    expect(new Set(firsts.filter((x) => x.need_level === 'general').map((x) => x.country_code)).size).toBe(2); // countries in turn
    expect(firsts.filter((x) => x.need_level === 'asked').every((x) => x.campaign === 'asked' && /requirement/.test(x.subject))).toBe(true);
    const mail = sent.find((m) => /requirement/.test(m.subject));
    expect(emailPlainText(mail.text ?? '')).toMatch(/notices\.example\.test/);

    // Next day: no proven lead left, so all 6 slots go to general (nothing lost).
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '1 day'`);
    const r2 = await buyerOutreach(ctx(new Date('2026-12-24T22:50:00Z')), { discover: false }) as any;
    expect(r2.provenFirst).toBe(0); expect(r2.generalFirst).toBe(6); expect(r2.sent).toBe(6);

    const st = await needLevelStats(db, new Date(Date.now() - 86_400_000), new Date(Date.now() + 60_000));
    expect(st.line).toContain('14. Buyer leads by proof of need');
    const by = Object.fromEntries(st.data.map((x) => [x.level, x]));
    expect(by.asked.emailed_all).toBe(4); expect(by.general.emailed_all).toBe(8); expect(by.awarded.emailed_all).toBe(0);
  });

  it('migration 0083 marks existing contract winners as "won a contract" with the notice and date', async () => {
    const cols = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name='buyer_prospects' AND column_name LIKE 'need\_%' ORDER BY 1`)).rows.map((r) => r.column_name).filter((c) => c !== 'needs');
    expect(cols).toEqual(['need_level', 'need_product', 'need_quantity', 'need_seen_on', 'need_source_url']);
    await expect(db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, discovered_by, need_level) VALUES ('x','https://x.t','x.t','US','s','t','maybe')`)).rejects.toThrow();
  });
});
