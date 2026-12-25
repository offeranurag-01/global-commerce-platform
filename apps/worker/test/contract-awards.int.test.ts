/** Contract-award winners as buyers (owner 22 Dec 2026: "whoever bids for a tender has to buy from somewhere"). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, setLlmClientForTests, buyerCampaignStats } from '@gacp/db';
import { parseContractsFinder, parseWorldBank, parseAusTender, collectAwards, resolveAwardWinners, wikidataWebsite, SKIP_WINNER } from '../src/handlers/contract-awards.js';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online', LLM_API_KEY: 'test', PAID_AI_SEARCH: 'on' };
let db: pg.Pool;
const sent: any[] = [];
let state: Record<string, unknown> = {};
const ctx = (now: Date, e: Record<string, string> = env) => ({ db, env: e, now, runId: '00000000-0000-4000-8000-000000000001', agent: { code: 'A37' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;

// Shapes as served on 22 Dec 2026 (trimmed).
const CF = { links: {}, releases: [
  { tender: { title: 'Wireless Tech Refresh', mainProcurementCategory: 'goods' }, parties: [{ id: 'B1', name: 'Norfolk Constabulary', roles: ['buyer'] }, { id: 'S1', name: 'Boxxe', roles: ['supplier'] }],
    awards: [{ id: 'A1', status: 'active', date: '2026-12-16T00:00:00Z', value: { amount: 140669, currency: 'GBP' }, suppliers: [{ id: 'S1', name: 'Boxxe' }], documents: [{ url: 'https://www.contractsfinder.service.gov.uk/Notice/abc' }] }] },
  { tender: { title: 'Road gritting salt 2027', mainProcurementCategory: 'goods' }, parties: [{ id: 'B2', name: 'Kent County Council', roles: ['buyer'] }, { id: 'S2', name: 'Saltworks Supplies Ltd', roles: ['supplier'], address: { countryName: 'United Kingdom' } }],
    awards: [{ id: 'A2', status: 'active', date: '2026-12-18T00:00:00Z', value: { amount: 52000, currency: 'GBP' }, suppliers: [{ id: 'S2', name: 'Saltworks Supplies Ltd' }], documents: [{ url: 'https://www.contractsfinder.service.gov.uk/Notice/def' }] }] },
  { tender: { title: 'Legal advice', mainProcurementCategory: 'services' }, parties: [], awards: [{ id: 'A3', suppliers: [{ id: 'S3', name: 'Law Co' }] }] },
] };
const WB = { data: [
  { procurement_category: 'Goods', wb_contract_number: '1891668', project_id: 'P508837', project_name: 'Health Security Program', borrower_country: 'Western and Central Africa', supplier: 'SYPHRA', supplier_country_code: 'TD', contract_description: 'IT equipment and consumables, lot 1', supplier_contract_amount_usd: 39270.07, contract_signing_date: '01-Jul-2026' },
  { procurement_category: 'Goods', wb_contract_number: '1900001', project_id: 'P1', project_name: 'Water', borrower_country: 'Kenya', supplier: 'Karachi Pumps', supplier_country_code: 'PK', contract_description: 'Pumps', supplier_contract_amount_usd: 1000, contract_signing_date: '01-Dec-2026' },
  { procurement_category: 'Consultant Services', wb_contract_number: '1900002', supplier: 'Advisers Ltd', supplier_country_code: 'KE', contract_description: 'Study' },
] };
const AU = { links: {}, releases: [
  { parties: [{ id: 'P1', name: 'Qrack Pty Ltd', roles: ['supplier'], address: { countryName: 'AUSTRALIA' } }, { id: 'P2', name: 'Department of Defence', roles: ['procuringEntity'] }],
    awards: [{ id: 'AW1', suppliers: [{ id: 'P1', name: 'Qrack Pty Ltd' }] }], contracts: [{ id: 'CN1', awardID: 'AW1', description: 'Storage racking', dateSigned: '2026-12-17T00:00:00Z', items: [{ classification: { id: '24102004' } }], value: { amount: '88000', currency: 'AUD' } }] },
  { parties: [{ id: 'P3', name: 'SG Fleet', roles: ['supplier'] }], awards: [{ id: 'AW2', suppliers: [{ id: 'P3', name: 'SG Fleet' }] }], contracts: [{ id: 'CN2', awardID: 'AW2', description: 'Fleet management services', items: [{ classification: { id: '80161505' } }] }] },
] };

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`INSERT INTO agent_runs (id, agent_code, trigger, status, attempt, started_at) VALUES ('00000000-0000-4000-8000-000000000001','A37','manual','running',1,now())`);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { setLlmClientForTests(null); setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false); await db?.end(); });

describe('contract-award winners (owner 22 Dec)', () => {
  it('parses goods and works awards from the three sources; services are left out', () => {
    expect(parseContractsFinder(CF).map((a) => [a.winnerName, a.winnerCountry, a.category])).toEqual([['Boxxe', 'GB', 'goods'], ['Saltworks Supplies Ltd', 'GB', 'goods']]);
    expect(parseWorldBank(WB).map((a) => [a.winnerName, a.winnerCountry, a.value])).toEqual([['SYPHRA', 'TD', 39270.07], ['Karachi Pumps', 'PK', 1000]]);
    expect(parseAusTender(AU).map((a) => [a.winnerName, a.winnerCountry, a.title, a.category])).toEqual([['Qrack Pty Ltd', 'AU', 'Storage racking', 'goods']]);
    expect(SKIP_WINNER.test('Boxxe')).toBe(true); expect(SKIP_WINNER.test('Acme Consulting Ltd')).toBe(true); expect(SKIP_WINNER.test('Saltworks Supplies Ltd')).toBe(false);
  });

  it('collects once a day per source; skips big resellers and countries we may not email (Pakistan)', async () => {
    const urls: string[] = [];
    setCrawlerFetchForTests(async (u: string) => {
      urls.push(u);
      const body = u.includes('contractsfinder') ? CF : u.includes('worldbank') ? WB : u.includes('tenders.gov.au') ? AU : null;
      return body ? { ok: true, status: 200, url: u, headers: { get: () => 'application/json' }, text: async () => JSON.stringify(body) } : { ok: false, status: 404, text: async () => '' };
    }, async () => true);
    const r = await collectAwards(ctx(new Date('2026-12-22T08:20:00Z')));
    expect(r).toEqual({ contracts_finder: 2, world_bank: 2, austender: 1 });
    const rows = (await db.query(`SELECT winner_name, status FROM contract_awards ORDER BY lower(winner_name)`)).rows;
    expect(rows).toEqual([{ winner_name: 'Boxxe', status: 'skipped' }, { winner_name: 'Karachi Pumps', status: 'skipped' }, { winner_name: 'Qrack Pty Ltd', status: 'new' },
      { winner_name: 'Saltworks Supplies Ltd', status: 'new' }, { winner_name: 'SYPHRA', status: 'new' }]);
    const before = urls.length;
    await collectAwards(ctx(new Date('2026-12-22T09:20:00Z'))); // same day: nothing fetched again
    expect(urls.length).toBe(before);
  });

  it('finds the winner\'s own site and published email; never emails a company already written to by hand', async () => {
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, status) VALUES ('sales@qrack.example','Racking offer','A hand-written offer with prices for racking.','buyer-hunt thread','sent')`);
    setLlmClientForTests(() => ({ beta: { messages: { create: async () => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn',
      content: [{ type: 'text', text: '{"items":[{"n":1,"website":"https://www.saltworks.example","email":"sales@saltworks.example","page":"https://saltworks.example/contact"},{"n":2,"website":"https://qrack.example","email":"sales@qrack.example","page":"https://qrack.example/contact"},{"n":3,"website":null,"email":null,"page":null}]}' }],
      usage: { input_tokens: 1000, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 3, web_fetch_requests: 0 } } }) } } }) as never);
    const r = await resolveAwardWinners(ctx(new Date('2026-12-22T09:20:00Z')));
    expect(r).toEqual({ looked: 3, prospects: 1 });
    const rows = (await db.query(`SELECT winner_name, status, note FROM contract_awards WHERE status <> 'skipped' OR note LIKE 'already%' ORDER BY lower(winner_name)`)).rows;
    expect(rows).toEqual([{ winner_name: 'Qrack Pty Ltd', status: 'skipped', note: 'already contacted or listed' }, { winner_name: 'Saltworks Supplies Ltd', status: 'prospect', note: null }, { winner_name: 'SYPHRA', status: 'no_website', note: null }]);
    const p = (await db.query(`SELECT host, country_code, segment, needs, discovered_by, award_id IS NOT NULL has_award FROM buyer_prospects`)).rows;
    expect(p).toEqual([{ host: 'saltworks.example', country_code: 'GB', segment: 'contract winners', needs: ['Road gritting salt 2027'], discovered_by: 'A37-award', has_award: true }]);
  });

  it('award winners are emailed first, about their contract, with the source named; replies count separately (campaign "award")', async () => {
    await db.query(`UPDATE system_settings SET value = (value - 'linear' - 'health' - 'rampHeld') || '{"enabled":true,"ramp":[2]}'::jsonb WHERE key='buyer_outreach'`);
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by) VALUES ('Older Co','https://older.example','older.example','US','offices','info@older.example','https://older.example','test')`);
    await db.query(`UPDATE buyer_prospects SET created_at = now() - interval '5 days' WHERE host='older.example'`);
    await db.query(`UPDATE system_settings SET value = value || '{"ramp":[1]}'::jsonb WHERE key='buyer_outreach'`);
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-22T22:50:00Z'), { ...env, LLM_API_KEY: '' })) as any;
    expect(r.sent).toBe(1);
    expect(sent[0].to).toBe('sales@saltworks.example');
    expect(sent[0].subject).toBe('Your contract: Road gritting salt 2027');
    expect(sent[0].text).toContain('for Kent County Council');
    expect(sent[0].text).toContain('Open Government Licence v3.0');
    expect(sent[0].text).toMatch(/within 24-48 hours/); expect(sent[0].text).not.toMatch(/72 hours/);
    expect(sent[0].text).not.toMatch(/20 minutes|72 hours/);
    const stats = await buyerCampaignStats(db);
    expect(stats.find((s) => s.campaign === 'award')).toMatchObject({ prospects: 1, sent: 1 });
  });

  it('with paid search off (owner 22 Dec), the winner\'s site comes from Wikidata and the email from its own site; no AI call; unknown winners stay without a site', async () => {
    let aiCalls = 0;
    setLlmClientForTests(() => ({ beta: { messages: { create: async () => { aiCalls++; throw new Error('no AI expected'); } } } }) as never);
    const urls: string[] = [];
    setCrawlerFetchForTests(async (u: string) => {
      urls.push(u);
      const json = (o: unknown) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, url: u, text: async () => JSON.stringify(o) });
      if (u.includes('wbsearchentities') && u.includes('Pumpco')) return json({ search: [{ id: 'Q123', label: 'Pumpco' }, { id: 'Q999', label: 'Pumpco Holdings Group' }] }) as never;
      if (u.includes('wbsearchentities')) return json({ search: [] }) as never;
      if (u.includes('wbgetentities')) return json({ entities: { Q123: { claims: { P856: [{ mainsnak: { datavalue: { value: 'https://www.pumpco.example/' } } }] } } } }) as never;
      if (u === 'https://pumpco.example/') return { ok: true, status: 200, headers: { get: () => 'text/html' }, url: u, text: async () => '<html><body>Pumps. <a href="mailto:sales@pumpco.example">sales@pumpco.example</a></body></html>' } as never;
      return { ok: false, status: 404, headers: { get: () => 'text/html' }, url: u, text: async () => '' } as never;
    }, async () => true);
    expect(await wikidataWebsite('Pumpco Ltd')).toBe('https://pumpco.example'); // legal suffix ignored, the longer name is a different company
    await db.query(`INSERT INTO contract_awards (source, external_id, winner_name, winner_country, title, category, awarded_on) VALUES
      ('world_bank','free-1','Pumpco Ltd','KE','Water pumps, lot 2','goods','2026-12-20'), ('world_bank','free-2','Tiny Local Traders','KE','Pipes','goods','2026-12-19')`);
    const r = await resolveAwardWinners(ctx(new Date('2026-12-22T10:20:00Z'), { ...env, PAID_AI_SEARCH: '' }));
    expect(r).toEqual({ looked: 2, prospects: 1, free: true });
    expect(aiCalls).toBe(0);
    const rows = (await db.query(`SELECT winner_name, status, note FROM contract_awards WHERE external_id LIKE 'free-%' ORDER BY external_id`)).rows;
    expect(rows).toEqual([{ winner_name: 'Pumpco Ltd', status: 'prospect', note: null }, { winner_name: 'Tiny Local Traders', status: 'no_website', note: 'not found in free sources (Wikidata, own-site check)' }]);
    expect((await db.query(`SELECT contact_email FROM buyer_prospects WHERE host='pumpco.example'`)).rows[0].contact_email).toBe('sales@pumpco.example');
    expect(urls.every((u) => !/anthropic/.test(u))).toBe(true);
  });
});
