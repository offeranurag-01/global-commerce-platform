/** A19 affiliate links and A47 commission tracking against a real Postgres. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, importCommissions } from '@gacp/db';
import { parseCommissionReport } from '@gacp/core';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, AFFILIATE_ENABLED: 'true', AFF_AWIN_ID: '4242', AFF_BAD: 'x' };
let db: pg.Pool; let prog = ''; let product = '';
const run = (code: string) => processJob(db, env, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const offer = async (src: string, extra: { tracked?: string | null; dest?: string; status?: string; programme?: string | null } = {}) =>
  (await db.query(`INSERT INTO offers (product_id, model, programme_id, country_code, currency_code, price, destination_url, tracked_url, status, source_merchant, source_product_id)
    VALUES ($1,'affiliate',$2,'GB','GBP',10,$3,$4,$5,'Acme',$6) RETURNING id`,
    [product, extra.programme === undefined ? prog : extra.programme, extra.dest ?? 'https://acme.example/p/' + src, extra.tracked ?? null, extra.status ?? 'pending', src])).rows[0].id as string;
const status = async (id: string) => (await db.query(`SELECT status, tracked_url FROM offers WHERE id=$1`, [id])).rows[0];

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  prog = (await db.query(`INSERT INTO affiliate_programmes (name, kind, status) VALUES ('Awin Acme','network','approved') RETURNING id`)).rows[0].id;
  product = (await db.query(`INSERT INTO products (slug, title, product_type) VALUES ('acme-mouse','Acme mouse','physical') RETURNING id`)).rows[0].id;
});
afterAll(async () => { await db?.end(); });

describe('A19 affiliate link management', () => {
  it('builds Amazon-style tag links for a provisional programme, from the AFF_* env var', async () => {
    const amz = (await db.query(`INSERT INTO affiliate_programmes (name, kind, status) VALUES ('Amazon test','network','applied') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO affiliate_link_templates (programme_id, template, allowed_hosts, publisher_id_ref, append_params)
      VALUES ($1,'{url}','{amazon.in}','AFF_AMAZON_IN','{"tag":"{publisherId}"}')`, [amz]);
    const id = await offer('amz1', { programme: amz, dest: 'https://www.amazon.in/dp/B0TEST1234' });
    await run('A19');
    expect(await status(id)).toEqual({ status: 'suspended', tracked_url: null }); // applied: no links yet
    await db.query(`UPDATE affiliate_programmes SET status='provisional' WHERE id=$1`, [amz]);
    const noEnv = await processJob(db, env, { id: `t-${Date.now()}`, data: { agentCode: 'A19', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as any;
    expect(noEnv.restored).toBe(1);
    await processJob(db, { ...env, AFF_AMAZON_IN: 'buysense05-21' }, { id: `t-${Date.now()}-b`, data: { agentCode: 'A19', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never);
    expect((await status(id)).tracked_url).toBe('https://www.amazon.in/dp/B0TEST1234?tag=buysense05-21');
    await db.query(`DELETE FROM offers WHERE id=$1`, [id]);
    await db.query(`DELETE FROM affiliate_programmes WHERE id=$1`, [amz]);
  });

  it('asks the owner for a template when offers have no link', async () => {
    const id = await offer('1');
    const r = await run('A19');
    expect(r.templateRequests).toBe(1);
    expect((await status(id)).tracked_url).toBeNull();
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE dedupe_key=$1`, [`a19-template-${prog}`])).rows[0].n).toBe(1);
  });

  it('builds links from the template and env publisher id, and removes links on foreign hosts', async () => {
    await db.query(`INSERT INTO affiliate_link_templates (programme_id, template, allowed_hosts, publisher_id_ref, append_params)
      VALUES ($1,'https://www.awin1.com/cread.php?awinmid=1&awinaffid={publisherId}&ued={encodedUrl}','{acme.example}','AFF_AWIN_ID','{"utm_source":"buysense"}')`, [prog]);
    const bad = await offer('2', { tracked: 'https://evil.example/r?u=1', status: 'active' });
    const r = await run('A19');
    const built = (await db.query(`SELECT tracked_url FROM offers WHERE source_product_id='1'`)).rows[0].tracked_url;
    expect(new URL(built).searchParams.get('awinaffid')).toBe('4242');
    expect(new URL(built).searchParams.get('ued')).toBe('https://acme.example/p/1?utm_source=buysense');
    expect(r).toMatchObject({ built: 1, disabled: 1 });
    expect(await status(bad)).toEqual({ status: 'disabled', tracked_url: null });
  });

  it('refuses publisher id references that are not AFF_* env vars', async () => {
    await db.query(`UPDATE affiliate_link_templates SET publisher_id_ref='DATABASE_URL'`);
    await offer('3');
    const r = await run('A19');
    expect(r.buildFailures).toBe(1);
    expect((await db.query(`SELECT tracked_url FROM offers WHERE source_product_id='3'`)).rows[0].tracked_url).toBeNull();
    await db.query(`UPDATE affiliate_link_templates SET publisher_id_ref='AFF_AWIN_ID'`);
  });

  it('suspends offers when the programme is suspended and restores them when it is approved again', async () => {
    const id = (await db.query(`SELECT id FROM offers WHERE source_product_id='1'`)).rows[0].id;
    await db.query(`UPDATE offers SET status='active' WHERE id=$1`, [id]);
    await db.query(`UPDATE affiliate_programmes SET status='suspended' WHERE id=$1`, [prog]);
    await run('A19');
    expect((await status(id)).status).toBe('suspended');
    await db.query(`UPDATE affiliate_programmes SET status='approved' WHERE id=$1`, [prog]);
    const r = await run('A19');
    expect(r.restored).toBeGreaterThanOrEqual(1);
    expect((await status(id)).status).toBe('pending');
  });
});

describe('A47 commission tracking', () => {
  it('imports reports idempotently and never moves paid back to pending', async () => {
    const click = await db.query(`INSERT INTO affiliate_clicks (offer_id, sub_id) SELECT id, 'sub-1' FROM offers WHERE source_product_id='1' RETURNING id`);
    expect(click.rowCount).toBe(1);
    const csv = 'id,commissionStatus,commissionAmount,saleAmount,transactionDate,clickRef,currency\nT1,pending,4.50,90,2026-12-01,sub-1,GBP\nT2,approved,2,40,2026-12-02,sub-x,GBP';
    const first = await importCommissions(db, prog, parseCommissionReport(csv, 'GBP').rows);
    expect(first).toMatchObject({ inserted: 2, matchedClicks: 1 });
    expect(await importCommissions(db, prog, parseCommissionReport(csv, 'GBP').rows)).toMatchObject({ inserted: 0, unchanged: 2 });
    await db.query(`UPDATE commissions SET status='paid' WHERE network_transaction_id='T2'`);
    expect(await importCommissions(db, prog, parseCommissionReport(csv.replace('T1,pending', 'T1,approved'), 'GBP').rows)).toMatchObject({ updated: 1, refused: 1 });
  });

  it('waits for its dependency, then reports totals, stuck commissions and overdue reports', async () => {
    const waiting = await run('A47');
    expect(JSON.stringify(waiting)).toMatch(/commission report imported/);
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements','["commission report imported or network reporting API configured"]') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
    await db.query(`INSERT INTO commissions (programme_id, network_transaction_id, status, amount, currency_code, event_at) VALUES ($1,'OLD','pending',3,'GBP', now() - interval '200 days')`, [prog]);
    const r = await run('A47');
    expect(r.liveProgrammes).toBe(1);
    expect(r.stuckPending[0]).toMatchObject({ programme: 'Awin Acme', n: 1 });
    expect(r.reportsOverdue).toEqual(['Awin Acme']);
    expect(r.unmatchedSubIds90d).toBeGreaterThanOrEqual(0);
    expect(r.totals.find((t: any) => t.status === 'paid')).toMatchObject({ n: 1, amount: 2 });
  });
});
