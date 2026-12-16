import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
const SECRET = 'group-secret-for-tests-0123456789';
process.env.GROUP_API_SECRET = SECRET;

const { migrate, seed } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
let db: pg.Pool; let app: any; let http: any;
const auth = { Authorization: `Bearer ${SECRET}` };

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('group status and task inbox', () => {
  it('hides every route without the secret', async () => {
    await request(http).get('/group/status').expect(404);
    await request(http).get('/group/status').set('Authorization', 'Bearer wrong-wrong-wrong-wrong-wrong-xx').expect(404);
    await request(http).post('/group/tasks').send({ agent: 'x', title: 'x', instruction: 'x' }).expect(404);
  });

  it('reports agents and aggregate KPIs only', async () => {
    const code = (await db.query(`SELECT code FROM agent_definitions ORDER BY code LIMIT 1`)).rows[0].code;
    await db.query(`INSERT INTO agent_runs (agent_code, trigger, status, error) VALUES ($1,'manual','failed','boom')`, [code]);
    const r = await request(http).get('/group/status').set(auth).expect(200);
    expect(r.body.contract).toBe('group-status/1');
    expect(r.body.business).toBe('buysense');
    const a = r.body.agents.find((x: any) => x.id === `buysense.${code}`);
    expect(a).toMatchObject({ runs24h: 1, failures24h: 1, lastError: 'boom' });
    expect(r.body.totals.agents).toBe(r.body.agents.length);
    expect(r.body.kpis.today).toHaveProperty('paidOrders', 0);
    expect(JSON.stringify(r.body)).not.toMatch(/@/); // no emails or other personal data
  });

  it('runs a task from assigned to done with evidence, idempotently', async () => {
    const body = { id: 'gt-test-1', agent: 'buysense.A01', title: 'Publish 3 gift guides', instruction: 'Publish three India gift guides', kpi: '3 pages live' };
    expect((await request(http).post('/group/tasks').set(auth).send(body).expect(200)).body.created).toBe(true);
    expect((await request(http).post('/group/tasks').set(auth).send(body).expect(200)).body.created).toBe(false);
    await request(http).post('/group/tasks/gt-test-1').set(auth).send({ status: 'accepted', response: 'On it' }).expect(200);
    await request(http).post('/group/tasks/gt-test-1').set(auth).send({ status: 'done' }).expect(400);
    const done = await request(http).post('/group/tasks/gt-test-1').set(auth).send({ status: 'done', outcome: '3 pages', evidence: ['https://buysense.online/guides/a'] }).expect(200);
    expect(done.body.task.evidence).toHaveLength(1);
    expect(done.body.task.history.map((h: any) => h.status)).toEqual(['assigned', 'accepted', 'done']);
    await request(http).post('/group/tasks/gt-test-1').set(auth).send({ status: 'in_progress' }).expect(409);
    await request(http).post('/group/tasks/nope').set(auth).send({ status: 'accepted' }).expect(404);
    const s = await request(http).get('/group/status').set(auth).expect(200);
    expect(s.body.tasks.done).toBe(1);
  });
});
