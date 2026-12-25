/** Creator open call (24 Dec 2026): applications are listed, never counted as replies. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { isCreatorApplication, recordCreatorApplication, creatorApplicationLines } from '../src/handlers/creator-applications.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('creator applications', () => {
  it('recognises the subject, lists each sender once, and shows the last 24 h in the report', async () => {
    expect(isCreatorApplication('1 January Reel')).toBe(true);
    expect(isCreatorApplication('Re: 1 January Reel - Priya, food creator')).toBe(true);
    expect(isCreatorApplication('1st Jan reel application')).toBe(true);
    expect(isCreatorApplication('Re: rice offer')).toBe(false);
    const now = new Date();
    await recordCreatorApplication(db, 'Maker@Example.com', '1 January Reel', now);
    await recordCreatorApplication(db, 'maker@example.com', 'Re: 1 January Reel', now); // same sender: once
    await recordCreatorApplication(db, 'old@example.com', '1 January Reel', new Date(now.getTime() - 3 * 86_400_000));
    const lines = await creatorApplicationLines(db, now);
    expect(lines[0]).toContain('2 in all, 1 in the last 24 h');
    expect(lines.join('\n')).toContain('maker@example.com');
    expect(lines.join('\n')).not.toContain('old@example.com');
    expect((await db.query(`SELECT count(*)::int n FROM outreach_log`)).rows[0].n).toBe(0);
  });
});
