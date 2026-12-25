/** 25 Dec 2026: an interrupted A37 run never sends an email twice or leaves a sent one unrecorded. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, sendMail } from '@gacp/db';
import { supplierOutreach } from '../src/handlers/outreach.js';
import { saveProspects } from '../src/handlers/procurement.js';
import { reconcileOutreachDrafts, takeSendLease, renewSendLease, releaseSendLease } from '../src/handlers/outreach-safety.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = (now: Date, runId = 'r1') => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId, agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

async function draft(prospectId: string, to: string, step: number, minutesAgo: number) {
  return (await db.query(`INSERT INTO outreach_log (prospect_id, direction, subject, body, status, created_by, to_email, step, created_at)
    VALUES ($1,'out','s','b','draft','A37',$2,$3, now() - make_interval(mins => $4)) RETURNING id`, [prospectId, to, step, minutesAgo])).rows[0].id as string;
}

describe('A37 send safety (25 Dec)', () => {
  it('both automatic email streams carry the full company address from the site (migration 0112)', async () => {
    const rows = (await db.query(`SELECT key, value->>'postalAddress' a FROM system_settings WHERE key IN ('supplier_outreach','buyer_outreach') ORDER BY key`)).rows;
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.a).toBe('Shashwatek Innovations Pvt Ltd, C-6, First Floor, Lohia Path, near Ashoka Tubewells, Gomti Nagar, Lucknow, Uttar Pradesh 226010, India');
  });

  it('settles drafts from email_log: sent becomes sent, failed becomes failed, skipped is removed, unknown stays', async () => {
    await saveProspects(db, 'A20', [
      { kind: 'wholesaler', name: 'One', website: 'https://one-supply.com', country: 'IN', contactEmail: 'sales@one-supply.com', contactSource: 'https://one-supply.com/contact' },
      { kind: 'wholesaler', name: 'Two', website: 'https://two-supply.com', country: 'IN', contactEmail: 'sales@two-supply.com', contactSource: 'https://two-supply.com/contact' },
      { kind: 'wholesaler', name: 'Three', website: 'https://three-supply.com', country: 'IN', contactEmail: 'sales@three-supply.com', contactSource: 'https://three-supply.com/contact' },
      { kind: 'wholesaler', name: 'Four', website: 'https://four-supply.com', country: 'IN', contactEmail: 'sales@four-supply.com', contactSource: 'https://four-supply.com/contact' },
    ]);
    const id = async (h: string) => (await db.query(`SELECT id FROM partner_prospects WHERE host=$1`, [h])).rows[0].id as string;
    const [a, b, c, d] = [await id('one-supply.com'), await id('two-supply.com'), await id('three-supply.com'), await id('four-supply.com')];
    const la = await draft(a, 'sales@one-supply.com', 0, 30);
    const lb = await draft(b, 'sales@two-supply.com', 0, 30);
    const lc = await draft(c, 'sales@three-supply.com', 0, 30);
    const ld = await draft(d, 'sales@four-supply.com', 0, 30);
    const fresh = await draft(d, 'sales@four-supply.com', 1, 1); // a run that is sending right now: left alone
    const el = (rel: string, status: string) => db.query(`INSERT INTO email_log (kind, to_email, subject, status, related_id, sent_at) VALUES ('supplier_outreach','x@y.com','s',$2,$1, now() - interval '29 minutes')`, [rel, status]);
    await el(la, 'sent'); await el(lb, 'failed'); await el(lc, 'skipped');
    const r = await reconcileOutreachDrafts(ctx(new Date()), 'supplier');
    expect(r).toEqual({ sent: 1, failed: 1, removed: 1, unknown: 1 });
    const st = async (lid: string) => (await db.query(`SELECT status, sent_at FROM outreach_log WHERE id=$1`, [lid])).rows[0];
    expect((await st(la)).status).toBe('sent');
    expect((await st(la)).sent_at).not.toBeNull();
    expect((await db.query(`SELECT status FROM partner_prospects WHERE id=$1`, [a])).rows[0].status).toBe('contacted');
    expect((await st(lb)).status).toBe('failed');
    expect(await st(lc)).toBeUndefined();
    expect((await st(ld)).status).toBe('draft');
    expect((await st(fresh)).status).toBe('draft');
    await db.query(`DELETE FROM outreach_log; DELETE FROM email_log; DELETE FROM partner_prospects`);
  });

  it('a follow-up left at draft by a cut-off run is never sent again; a first email with an unknown draft is not repeated', async () => {
    await saveProspects(db, 'A20', [
      { kind: 'wholesaler', name: 'Five', website: 'https://five-supply.com', country: 'IN', contactEmail: 'sales@five-supply.com', contactSource: 'https://five-supply.com/contact' },
      { kind: 'wholesaler', name: 'Six', website: 'https://six-supply.com', country: 'IN', contactEmail: 'sales@six-supply.com', contactSource: 'https://six-supply.com/contact' },
    ]);
    const five = (await db.query(`SELECT id FROM partner_prospects WHERE host='five-supply.com'`)).rows[0].id;
    const six = (await db.query(`SELECT id FROM partner_prospects WHERE host='six-supply.com'`)).rows[0].id;
    // Five: first email sent 30 days ago, its follow-up was being sent when the run was cut off (no email_log row).
    await db.query(`INSERT INTO outreach_log (prospect_id, direction, subject, body, status, created_by, to_email, step, sent_at, created_at) VALUES ($1,'out','s','b','sent','A37','sales@five-supply.com',0, now() - interval '30 days', now() - interval '30 days')`, [five]);
    await db.query(`UPDATE partner_prospects SET status='contacted' WHERE id=$1`, [five]);
    await draft(five, 'sales@five-supply.com', 1, 60);
    // Six: first email cut off mid-send.
    await draft(six, 'sales@six-supply.com', 0, 60);
    sent.length = 0;
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[50]}'::jsonb WHERE key='supplier_outreach'`);
    const r = await supplierOutreach(ctx(new Date('2026-12-28T10:20:00Z')), { lookUp: false });
    expect(r).toMatchObject({ sent: 0, reconciled: { unknown: 2 } });
    expect(sent.map((m) => m.to)).toEqual([]);
  });

  it('only one run sends at a time; the lease is renewed by its holder and ends when released or expired', async () => {
    const one = ctx(new Date(), 'run-1'), two = ctx(new Date(), 'run-2');
    expect(await takeSendLease(one, 'buyer')).toBe(true);
    expect(await takeSendLease(two, 'buyer')).toBe(false);
    expect(await renewSendLease(one, 'buyer')).toBe(true);
    expect(await renewSendLease(two, 'buyer')).toBe(false);
    expect(await takeSendLease(two, 'supplier')).toBe(true); // streams are separate
    await releaseSendLease(one, 'buyer');
    expect(await takeSendLease(two, 'buyer')).toBe(true);
    expect(await renewSendLease(one, 'buyer')).toBe(false); // run-1 lost it: it stops sending
    await db.query(`UPDATE system_settings SET value = jsonb_set(value, '{until}', to_jsonb(now() - interval '1 minute')) WHERE key='a37_send_lease_buyer'`);
    expect(await takeSendLease(one, 'buyer')).toBe(true); // an expired lease (holder died) can be taken
  });

  it('an email that went out is reported as sent even when recording it fails (never retried, so never sent twice)', async () => {
    const realQuery = db.query.bind(db);
    let failInserts = 2;
    (db as any).query = (...a: any[]) => { if (typeof a[0] === 'string' && a[0].startsWith('INSERT INTO email_log') && failInserts-- > 0) return Promise.reject(new Error('Connection terminated due to connection timeout')); return realQuery(...a); };
    try {
      sent.length = 0;
      const r = await sendMail(db, env, { kind: 'supplier_outreach', to: 'sales@seven-supply.in', subject: 's', text: 'b', relatedId: 'x1' });
      expect(r.status).toBe('sent');
      expect(sent).toHaveLength(1);
    } finally { (db as any).query = realQuery; }
  });
});
