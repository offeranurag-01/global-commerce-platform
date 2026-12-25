import { describe, expect, it, vi } from 'vitest';
import { createPool, retryConnect } from '@gacp/db';

describe('one more try when the database is still waking up (S27)', () => {
  it('tries again once when no connection was made', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('Connection terminated due to connection timeout')).mockResolvedValue('ok');
    expect(await retryConnect(run)).toBe('ok');
    expect(run).toHaveBeenCalledTimes(2);
  });
  it('gives up after the second failure', async () => {
    const run = vi.fn().mockRejectedValue(new Error('timeout exceeded when trying to connect'));
    await expect(retryConnect(run)).rejects.toThrow('timeout exceeded');
    expect(run).toHaveBeenCalledTimes(2);
  });
  it('never repeats a statement that may have reached the database', async () => {
    for (const m of ['Connection terminated unexpectedly', 'canceling statement due to statement timeout', 'duplicate key value']) {
      const run = vi.fn().mockRejectedValue(new Error(m));
      await expect(retryConnect(run)).rejects.toThrow(m);
      expect(run).toHaveBeenCalledTimes(1);
    }
  });
  it('works through a real pool: a server that never answers is tried twice, for query() and connect()', async () => {
    const { createServer } = await import('node:net');
    let hits = 0; const socks: import('node:net').Socket[] = [];
    const srv = createServer((s) => { hits++; socks.push(s); s.on('error', () => {}); });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    process.env.DB_CONNECT_TIMEOUT_MS = '150';
    const pool = createPool(`postgres://u:p@127.0.0.1:${(srv.address() as { port: number }).port}/x`);
    delete process.env.DB_CONNECT_TIMEOUT_MS;
    await expect(pool.query('SELECT 1')).rejects.toThrow(/timeout/);
    expect(hits).toBe(2);
    await expect(pool.connect()).rejects.toThrow(/timeout/);
    expect(hits).toBe(4);
    await pool.end(); socks.forEach((s) => s.destroy()); srv.close();
  });
});
