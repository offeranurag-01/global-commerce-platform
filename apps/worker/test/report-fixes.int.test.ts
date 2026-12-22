/** Fixes from the owner's 21 Dec daily report (22 Dec 2026). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';
import { agentsNotRun, groupedActions } from '../src/handlers/finance.js';
import { loadImapFlow } from '../src/handlers/idle.js';
import { makeContext } from '../src/context.js';
import { mineOwnData } from '../src/handlers/growth-research.js';
import { AGENTS } from '@gacp/core';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const env = { DATABASE_URL: DB };
const run = (code: string) => processJob(db, env, { id: `rf-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('21 Dec report fixes', () => {
  it('loads the IMAP client (A18)', async () => {
    expect(typeof (await loadImapFlow())).toBe('function');
  });

  it('only reports agents as idle when they were due; event agents are listed apart', () => {
    const now = new Date('2026-12-22T03:00:00Z'); // Tuesday 08:30 IST
    const r = agentsNotRun([
      { code: 'A41', schedule: 'event', runs24: 0, last_started: null },
      { code: 'A53', schedule: '0 3 * * 0', runs24: 0, last_started: '2026-12-20T03:00:05Z' }, // weekly, Sunday: not due in 24 h
      { code: 'A11', schedule: '*/30 * * * *', runs24: 0, last_started: '2026-12-20T00:00:00Z' }, // due and missed
      { code: 'A52', schedule: '*/5 * * * *', runs24: 12, last_started: '2026-12-22T02:55:00Z' },
    ], now);
    expect(r).toEqual({ idle: ['A11'], onDemand: ['A41'] });
  });

  it('groups repeated owner actions', () => {
    const at = (d: string) => new Date(d);
    const lines = groupedActions([
      { title: 'Meta API blocked: Facebook asks you to confirm your account', urgency: 'urgent', created_at: at('2026-12-17T05:00:00Z') },
      { title: 'Daily AI budget reached', urgency: 'urgent', created_at: at('2026-12-20T05:00:00Z') },
      { title: 'Meta API blocked: Facebook asks you to confirm your account', urgency: 'urgent', created_at: at('2026-12-21T05:00:00Z') },
      { title: 'Growth ideas 2026-12-21: 5 new ideas', urgency: 'normal', created_at: at('2026-12-21T05:00:00Z') },
      { title: 'Growth ideas 2026-12-22: 4 new ideas', urgency: 'normal', created_at: at('2026-12-22T05:00:00Z') },
    ]);
    expect(lines[0]).toBe('YOUR OPEN ACTIONS: 4 different things (5 open entries including repeats). Most urgent first:');
    expect(lines[1]).toMatch(/Meta API blocked.*\(raised 2 times since 17 Dec\)/);
  });

  it('a repeated notice replaces the older open one', async () => {
    const ctx = makeContext(db, AGENTS.find((a) => a.code === 'A57')!, 'run-x', env, {} as never);
    await ctx.ownerAction({ kind: 'other', title: 'Daily AI budget reached', reason: 'day 1', service: 'cost control', dedupeKey: 'ai-budget:2026-12-20' });
    await ctx.ownerAction({ kind: 'other', title: 'Daily AI budget reached', reason: 'day 2', service: 'cost control', dedupeKey: 'ai-budget:2026-12-21' });
    const open = (await db.query(`SELECT reason FROM owner_actions WHERE title='Daily AI budget reached' AND status='open'`)).rows;
    expect(open).toEqual([{ reason: 'day 2' }]);
  });

  it('A11 finds near-identical titles without scanning every pair', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE parent_id IS NULL LIMIT 1`)).rows[0].id;
    for (const [s, t] of [['k1', 'Stainless steel electric kettle 1.7 L'], ['k2', 'Stainless steel electric kettle 1.7L'], ['m1', 'Ceramic coffee mug']])
      await db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$2,'physical','active',$3)`, [s, t, cat]);
    const r = await run('A11');
    expect(r.newCandidates).toBe(1);
    expect((await run('A11')).newCandidates).toBe(0);
  });

  it('A57 logs which agents the AI cap stopped, and the research step marks our own test orders', async () => {
    await db.query(`UPDATE budgets SET amount=0.01 WHERE key='ai_daily_usd'`);
    await db.query(`INSERT INTO agent_costs (agent_code, provider, model, input_tokens, output_tokens, cost_usd) VALUES ('A25','anthropic','m',1,1,0.05)`);
    await run('A57');
    const log = (await db.query(`SELECT value FROM system_settings WHERE key='budget_paused_log'`)).rows[0].value;
    expect(Object.keys(Object.values(log)[0] as object)).toContain('A25');
    await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, idempotency_key, payment_mode) VALUES ('boss@example.com','US','USD',10,10,'k1','live'), ('shopper@example.com','US','USD',10,10,'k2','live')`);
    const d = await mineOwnData(db, { ADMIN_BOOTSTRAP_EMAIL: 'Boss@example.com' });
    expect(d.orders).toEqual([{ who: 'our own test', status: 'created', n: 1, paid: 0 }, { who: 'shopper', status: 'created', n: 1, paid: 0 }]);
  });
});
