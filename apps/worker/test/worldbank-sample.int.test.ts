// 27 Dec (coordinator, on the owner's "research everywhere we can get buyers"): World Bank notices, read-only sample first.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { parseWorldBankNotices, sampleWorldBank, promoteOpenTenders } from '../src/handlers/open-tenders.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const now = new Date('2026-12-27T04:00:00Z');
const ctx = () => { let state: Record<string, unknown> = {};
  return { db, env: {}, now, runId: 'r', agent: { code: 'A37' }, flags: {}, log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never; };
// Synthetic test notices (labelled synthetic; shapes follow the API's field names).
const n = (o: any = {}) => ({ id: o.id ?? 'OP-TEST-1', notice_type: 'Invitation for Bids', notice_status: 'Published', procurement_group: o.group ?? 'GO',
  submission_deadline_date: o.end ?? '2027-01-20T00:00:00Z', project_ctry_name: o.country ?? 'Kenya', bid_description: o.title ?? 'Supply of laboratory equipment',
  procurement_method_name: 'Request for Bids', contact_email: o.email ?? 'procurement@example-agency.go.ke', contact_organization: o.org ?? 'Synthetic Test Agency', submission_date: '2026-12-20T00:00:00Z' });

beforeAll(async () => { db = new pg.Pool({ connectionString: DB }); await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await migrate(db); await seed(db); });
afterAll(async () => { setCrawlerFetchForTests(null); await db?.end(); });

describe('World Bank read-only sample', () => {
  it('keeps open goods notices with a published, non-free-mail email; drops works, closed, free mail', () => {
    const r = parseWorldBankNotices({ procnotices: [n(), n({ id: 'b', group: 'CW' }), n({ id: 'c', end: '2026-12-28T00:00:00Z' }), n({ id: 'd', email: 'pd@yahoo.com' }), n({ id: 'e', email: '' })] }, now);
    expect(r).toMatchObject({ fetched: 5, goods: 4, open: 3, withEmail: 1 });
    expect(r.kept[0]).toMatchObject({ source: 'worldbank', country: 'KE', contactEmail: 'procurement@example-agency.go.ke', category: 'goods' });
  });

  it('saves the sample as skipped with a reason, never promotes it, and skips Pakistan and known buyers', async () => {
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, discovered_by, audience) VALUES ('Known', 'https://known.example.org', 'known.example.org', 'KE', 'test', 'test', 'buyer')`);
    setCrawlerFetchForTests(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ procnotices: [n(), n({ id: 'pk', country: 'Pakistan', email: 'p@agency.gov.pk' }), n({ id: 'k', email: 'buy@known.example.org' })] }), headers: { get: () => 'application/json' } }) as never);
    const c = ctx();
    expect(await sampleWorldBank(c)).toMatchObject({ saved: 3, wouldLead: 1 });
    expect(await sampleWorldBank(c)).toBeNull(); // once a day
    const rows = (await db.query(`SELECT external_id, status, note FROM open_tenders WHERE source='worldbank' ORDER BY external_id`)).rows;
    expect(rows.every((x) => x.status === 'skipped')).toBe(true);
    expect(rows.find((x) => x.external_id === 'pk').note).toMatch(/not emailed/);
    expect(rows.find((x) => x.external_id === 'k').note).toMatch(/already a lead/);
    expect(rows.find((x) => x.external_id === 'OP-TEST-1').note).toMatch(/would be a lead/);
    expect(await promoteOpenTenders(c)).toBe(0);
    expect((await db.query(`SELECT count(*)::int n FROM buyer_prospects WHERE tender_id IS NOT NULL`)).rows[0].n).toBe(0);
  });
});
