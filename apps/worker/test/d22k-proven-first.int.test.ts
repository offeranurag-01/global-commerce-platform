// D22k (24 Dec, coordinator on the 23 Dec report): "asked now" leads go ahead of general companies, general first emails halve
// above 3% bounces and pause above 5% (re-checked every run), opt-outs within 2 minutes are shown apart, and countries on a
// holiday hold are crawled after the working ones.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, buyerCampaignStats } from '@gacp/db';
import { setHolidayCalendarForTests } from '@gacp/core';
import { buyerOutreach, generalBounceFactor, provenCountryDailyMax } from '../src/handlers/buyer-outreach.js';
import { setCrawlerFetchForTests, refillPages, crawlCandidates } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const ctx = (now: Date) => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};
const add = (host: string, country: string, level: 'asked' | 'general') =>
  db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, need_level, need_product, need_source_url, need_seen_on)
    VALUES ($1,$2,$1,$3,'offices and agencies',$4,$2,'test',$5,$6,$7,'2026-12-20') RETURNING id`,
    [host, `https://${host}`, country, `info@${host}`, level, level === 'asked' ? 'steel pipes' : null, level === 'asked' ? `https://notices.example.test/${host}` : null]);
/** Past buyer emails over the last 7 days, `bounced` of them bounced, for the guard's sample. */
async function history(n: number, bounced: number) {
  for (let i = 0; i < n; i++) {
    const id = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, status)
      VALUES ($1,$2,$1,'IN','s',$3,$2,'test','contacted') RETURNING id`, [`old${i}.com`, `https://old${i}.com`, `info@old${i}.com`])).rows[0].id;
    await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, created_by, status, step, subject, body, to_email, sent_at, campaign) VALUES ($1,'out','A37','sent',9,'s','b',$2, now() - interval '2 days','ab-items')`, [id, `info@old${i}.com`]);
    if (i < bounced) await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'bounce')`, [`info@old${i}.com`]);
  }
}

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async () => ({ messageId: `m${Math.random()}` }), verify: async () => true }));
});
beforeEach(async () => {
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[8],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
});
afterAll(async () => { setHolidayCalendarForTests(false); await db?.end(); });

describe('D22k proven first, bounce guard on general emails', () => {
  it('guard: halve above 3%, pause above 5%, full below; small samples change nothing', () => {
    expect(generalBounceFactor({ sent: 100, bounces: 2 })).toEqual({ factor: 1, rate: 2 });
    expect(generalBounceFactor({ sent: 100, bounces: 4 })).toEqual({ factor: 0.5, rate: 4 });
    expect(generalBounceFactor({ sent: 100, bounces: 6 })).toEqual({ factor: 0, rate: 6 });
    expect(generalBounceFactor({ sent: 10, bounces: 6 }).factor).toBe(1);
    expect(provenCountryDailyMax(201)).toBe(101);
  });

  it('asked-now leads fill the run before general; one country may take half the cap for them', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"ramp":[24]}'::jsonb WHERE key='buyer_outreach'`);
    for (let i = 0; i < 14; i++) await add(`asked${i}.gov.test`, 'IN', 'asked');
    for (let i = 0; i < 3; i++) { await add(`general${i}.com`, 'IN', 'general'); await add(`general${i}.ng`, 'NG', 'general'); }
    const r = await buyerOutreach(ctx(new Date('2026-12-23T22:50:00Z')), { discover: false }) as any;
    // cap 24: a quarter per country would stop IN at 6; asked-now leads may take 12 there. IN is then full, so general goes to NG.
    expect(r.provenFirst).toBe(12);
    expect(r.generalFirst).toBe(3);
    const general = (await db.query(`SELECT DISTINCT b.country_code FROM outreach_log l JOIN buyer_prospects b ON b.id=l.buyer_prospect_id WHERE b.need_level='general'`)).rows;
    expect(general).toEqual([{ country_code: 'NG' }]);
  });

  it('bounces at 4% halve the general first emails; at 6% only proven leads get first emails', async () => {
    await history(100, 4);
    for (let i = 0; i < 8; i++) await add(`general${i}.com`, i % 2 ? 'IN' : 'NG', 'general');
    const r = await buyerOutreach(ctx(new Date('2026-12-23T22:50:00Z')), { discover: false }) as any;
    expect(r.generalBounceGuard).toEqual({ factor: 0.5, rate: 4 });
    expect(r.generalFirst).toBe(4);

    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('info@old50.com','bounce'), ('info@old51.com','bounce')`);
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '1 day' WHERE step=0`);
    await add('asked-ng.gov.test', 'NG', 'asked');
    const r2 = await buyerOutreach(ctx(new Date('2026-12-24T22:50:00Z')), { discover: false }) as any;
    expect(r2.generalBounceGuard.factor).toBe(0);
    expect(r2.generalFirst).toBe(0); expect(r2.provenFirst).toBe(1);
  });

  it('campaign results show link opt-outs within 2 minutes apart from later ones', async () => {
    const a = (await add('a.com', 'IN', 'general')).rows[0].id, b = (await add('b.com', 'IN', 'general')).rows[0].id;
    for (const [id, mail] of [[a, 'info@a.com'], [b, 'info@b.com']] as const)
      await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, created_by, status, step, subject, body, to_email, sent_at, campaign) VALUES ($1,'out','A37','sent',0,'s','b',$2, now() - interval '1 hour','ab-items')`, [id, mail]);
    await db.query(`INSERT INTO outreach_suppressions (email, reason, created_at) VALUES ('info@a.com','opt_out', now() - interval '59 minutes'), ('info@b.com','opt_out', now() - interval '10 minutes')`);
    expect((await buyerCampaignStats(db)).find((x) => x.campaign === 'ab-items')).toMatchObject({ stops: 2, quickStops: 1 });
  });

  it('while the US is on its holiday hold, working countries are crawled first and refills read twice the pages', async () => {
    setHolidayCalendarForTests(true);
    try {
      expect(refillPages(3, new Date('2026-12-28T10:00:00Z'))).toBe(6);
      expect(refillPages(3, new Date('2027-01-12T10:00:00Z'))).toBe(3);
      for (let i = 0; i < 3; i++) await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment, created_at)
        VALUES ('sam',$1,$1,$2,$1,'US','x','buyer','general manufacturing', now() - interval '1 day')`, [`us${i}.com`, `https://us${i}.com`]);
      await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment) VALUES ('wikidata','in1.in','in1.in','https://in1.in','in1.in','IN','x','buyer','general manufacturing')`);
      await crawlCandidates(ctx(new Date('2026-12-28T10:00:00Z')), 1, 5_000, 1);
      const checked = (await db.query(`SELECT country_code FROM company_candidates WHERE checked_at IS NOT NULL`)).rows.map((x) => x.country_code);
      expect(checked).toEqual(['IN']);
    } finally { setHolidayCalendarForTests(false); }
  });
});
