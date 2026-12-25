/** The owner's 75 permanent campaigns (24 Dec 2026). Requires TEST_DATABASE_URL. All rows made here are test data in a test database. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { AGENTS } from '@gacp/core';
import { makeContext } from '../src/context.js';
import { HANDLERS } from '../src/handlers/index.js';
import { campaignAudit, campaignReport, campaignRows, campaignUpkeep } from '../src/handlers/campaigns.js';
// @ts-expect-error plain script without types
import { campaignRun } from '../../../scripts/log-campaign-run.mjs';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const now = new Date('2026-12-24T12:00:00Z');
const one = async (id: number, at = now) => (await campaignRows(db, at)).find((c) => c.id === id)!;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('75 campaigns', () => {
  it('registers exactly 75, each with an agent that has a handler, a next date and a unique tag; none can be deleted', async () => {
    const rows = await campaignRows(db, now);
    expect(rows.map((c) => c.id)).toEqual(Array.from({ length: 75 }, (_, i) => i + 1));
    expect(rows.every((c) => HANDLERS[c.agent_code] && c.next_run_at)).toBe(true);
    expect(rows.filter((c) => c.promoted).map((c) => c.id)).toEqual([1, 4, 10, 16, 19, 23, 25, 48]);
    expect(await campaignAudit(db, now, rows)).toMatchObject({ registered: 75, missing: [], withoutAgent: [], activeWithoutEvidence: [], overdue: [] });
    await expect(db.query(`DELETE FROM marketing_campaigns WHERE id=75`)).rejects.toThrow(/permanent/);
  });

  it('counts only confirmed, non-test enquiries by tag or alias; confirmed orders give GMV; synthetic quotes never count', async () => {
    const req = (email: string, tag: string, confirmed: boolean, k: string) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind, confirmed_at, utm_campaign)
      VALUES ($1,'valves','t',10,'USD',$2,$3,'business',$4,$5) RETURNING id`, [email, `c-${k}`, `s-${k}`, confirmed ? now : null, tag]);
    const real = (await req('a@example.com', 'c01-beat-my-quotation', true, '1')).rows[0].id;
    await req('b@example.com', 'ab-invoice', true, '2');
    await req('c@example.com', 'c01-beat-my-quotation', false, '3');
    await req('info@buysense.online', 'c01-beat-my-quotation', true, '4');
    expect(await one(1)).toMatchObject({ rfqs: 2, quotes: 0, orders: 0, gmv: {} });
    const u = (await db.query(`INSERT INTO users (email, password_hash) VALUES ('s@example.com','x') RETURNING id`)).rows[0].id;
    const s = (await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, utm_campaign) VALUES ($1,'Test Co','IN','T','c23-unused-capacity') RETURNING id`, [u])).rows[0].id;
    const quote = (synthetic: boolean) => db.query(`INSERT INTO rfq_quotes (request_id, supplier_id, unit_price, quantity, currency_code, lead_days, valid_until, status, is_synthetic, order_confirmed_at, gmv_evidence, gmv_evidence_ref)
      VALUES ($1,$2,5,100,'USD',7,'2027-02-01','accepted',$3,$4,'purchase_order','PO-1')`, [real, s, synthetic, now]);
    await quote(true);
    expect(await one(1)).toMatchObject({ quotes: 0, orders: 0, gmv: {} });
    await db.query(`DELETE FROM rfq_quotes`); await quote(false);
    expect(await one(1)).toMatchObject({ quotes: 1, orders: 1, gmv: { USD: 500 }, contribution: { USD: 0 } }); // GMV is not a received fee
    expect((await one(23)).suppliers).toBe(1);
  });

  it('A01: recorded work makes a READY campaign active and moves its date; a date passed with no work is reported, not hidden', async () => {
    const later = new Date('2026-12-28T12:00:00Z');
    await db.query(`INSERT INTO marketing_campaign_runs (campaign_id, ran_at, channel, evidence, created_by) VALUES (48,'2026-12-25T05:00:00Z','linkedin','https://example.com/post','test'), (16,'2026-12-27T14:00:00Z','research','synthetic row','test')`);
    await db.query(`UPDATE marketing_campaign_runs SET is_synthetic=true WHERE campaign_id=16`);
    const a = await campaignUpkeep(db, later);
    const c48 = await one(48, later);
    expect(c48.status).toBe('ACTIVE'); expect(c48.next_run_at!.toISOString()).toBe('2027-01-01T05:00:00.000Z');
    expect((await one(16, later)).status).toBe('READY');
    expect(a.overdue).toEqual(expect.arrayContaining([23])); expect(a.overdue).not.toContain(48);
    expect((await campaignAudit(db, new Date('2027-03-01T00:00:00Z'))).activeWithoutEvidence).toContain(48);
  });

  it('a paused agent is flagged, A01 lists it, and the report states zeros plainly', async () => {
    await db.query(`UPDATE agent_definitions SET paused=true WHERE code='A20'`);
    expect((await campaignAudit(db, now)).withoutAgent).toContain(23);
    const ctx = makeContext(db, AGENTS.find((x) => x.code === 'A01')!, 'run-A01', { DATABASE_URL: DB }, {} as never);
    const out = await HANDLERS['A01']!(ctx) as { priorities: { item: string }[] };
    expect(out.priorities.some((p) => /Campaigns .*23.* paused or disabled agent/.test(p.item))).toBe(true);
    const text = (await campaignReport(db, now)).join('\n');
    expect(text).toContain('Registered 75 of 75'); expect(text).toContain('GMV USD 500.00 (GMV is not revenue), fees received 0');
    expect(text).toMatch(/Best: 01 Beat My Quotation/); expect(text).not.toMatch(/NaN|undefined|null/);
  });

  it('hand-recorded work must be past, on a known campaign, and free of email addresses', () => {
    const ok = { id: '1', channel: 'linkedin', at: '2026-12-24T10:00:00+05:30', evidence: 'https://linkedin.com/feed/update/1' };
    expect(campaignRun(ok, now).run).toMatchObject({ id: 1, channel: 'linkedin' });
    for (const bad of [{ id: '76' }, { channel: 'tv' }, { at: '2026-12-25T10:00:00Z' }, { at: 'today' }, { evidence: 'sent to a@b.com' }]) expect(campaignRun({ ...ok, ...bad }, now).error).toBeTruthy();
  });
});
