/** Christmas and New Year sending calendar (owner 23 Dec: "Start sending us emails from 2nd Jan", "Untill then try other all countries"). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { setHolidayCalendarForTests } from '@gacp/core';
import { buyerOutreach, askedHolidayGuard, ASKED_HOLIDAY_DAILY } from '../src/handlers/buyer-outreach.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
let state: Record<string, unknown> = { awardsDay: { contracts_finder: '2027-01-02', world_bank: '2027-01-02', austender: '2027-01-02' } };
const ctx = (now: Date) => ({ db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  setHolidayCalendarForTests(true);
});
afterAll(async () => { setHolidayCalendarForTests(false); await db?.end(); });

describe('holiday calendar for buyer emails', () => {
  it('US follow-ups wait until 2 Jan while India and the UK go; on 2 Jan only a small US batch goes', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"ramp":[201],"postalAddress":"C-6 Lohia Path, Lucknow"}'::jsonb - 'linear' - 'rampHeld' WHERE key='buyer_outreach'`);
    const add = async (host: string, cc: string) => {
      const id = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, sells, contact_email, contact_source, discovered_by, status)
        VALUES ($1,$2,$1,$3,'IT hardware buyers','{}',$4,$2,'t','contacted') RETURNING id`, [host, `https://${host}`, cc, `info@${host}`])).rows[0].id;
      await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, body, status, created_by, to_email, step, campaign, sent_at)
        VALUES ($1,'out','s','b','sent','A37','x',0,'ab-items', now() - interval '8 days')`, [id]);
    };
    for (let i = 0; i < 30; i++) await add(`us${i}.example`, 'US');
    await add('in1.example', 'IN'); await add('gb1.example', 'GB');
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-29T22:50:00Z')), { discover: false }) as any;
    expect(r.holidayHeld).toContain('US');
    expect(sent.map((m) => m.to).sort()).toEqual(['info@gb1.example', 'info@in1.example']);

    sent.length = 0;
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '1 day'`);
    await buyerOutreach(ctx(new Date('2027-01-02T22:50:00Z')), { discover: false });
    const us = sent.filter((m) => /@us\d+\.example$/.test(m.to));
    expect(us.length).toBe(20);
  });

  it('25 Dec: a buyer that posted a requirement still gets its first email in a closed country; general ones and the US wait', async () => {
    await db.query(`DELETE FROM outreach_log`); await db.query(`DELETE FROM buyer_prospects`);
    const add = (host: string, cc: string, level: 'asked' | 'general') => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, sells, contact_email, contact_source, discovered_by, status, need_level, need_product, need_source_url)
      VALUES ($1,$2,$1,$3,'IT hardware buyers','{}',$4,$2,'t','prospect',$5,$6,$7)`, [host, `https://${host}`, cc, `info@${host}`, level, level === 'asked' ? 'Supply of 20 laptops' : null, level === 'asked' ? `https://${host}/tenders/1` : null]);
    await add('ke-asked.example', 'KE', 'asked'); await add('ke-general.example', 'KE', 'general');
    await add('us-asked.example', 'US', 'asked'); await add('in-general.example', 'IN', 'general');
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-25T10:30:00Z')), { discover: false }) as any;
    expect(r.holidayHeld).toEqual(expect.arrayContaining(['KE', 'US']));
    const to = sent.map((m) => m.to).sort();
    expect(to).toContain('info@ke-asked.example');
    expect(to).not.toContain('info@ke-general.example');
    expect(to).not.toContain('info@us-asked.example');
    expect(r.askedHolidayPass).toBe(1);
  });

  it('the holiday pass stops while proven leads bounce above 5%, and counts its daily allowance', async () => {
    await db.query(`DELETE FROM outreach_log`); await db.query(`DELETE FROM outreach_suppressions`); await db.query(`DELETE FROM buyer_prospects`);
    for (let i = 0; i < 20; i++) {
      const id = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, sells, contact_email, contact_source, discovered_by, status, need_level)
        VALUES ($1,$2,$1,'KE','x','{}',$3,$2,'t','contacted','asked') RETURNING id`, [`b${i}.example`, `https://b${i}.example`, `info@b${i}.example`])).rows[0].id;
      await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, body, status, created_by, to_email, step, sent_at) VALUES ($1,'out','s','b','sent','A37','x',0, now())`, [id]);
    }
    let g = await askedHolidayGuard({ db } as never, ['KE']);
    expect(g).toMatchObject({ left: ASKED_HOLIDAY_DAILY - 20 < 0 ? 0 : ASKED_HOLIDAY_DAILY - 20, stop: false, bounceRate: 0 });
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('info@b1.example','bounce'),('info@b2.example','bounce')`);
    g = await askedHolidayGuard({ db } as never, ['KE']);
    expect(g.stop).toBe(true);
    expect(g.bounceRate).toBe(10);
  });
});

