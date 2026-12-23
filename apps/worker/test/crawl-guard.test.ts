import { describe, it, expect } from 'vitest';
import { readCapped, crawlPaused } from '../src/handlers/company-crawler.js';

describe('crawl guard (23 Dec)', () => {
  it('stops reading a body at the byte cap', async () => {
    const chunk = new TextEncoder().encode('a'.repeat(1000));
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({ pull(c) { pulled++; if (pulled > 1000) c.close(); else c.enqueue(chunk); } });
    const out = await readCapped({ text: async () => { throw new Error('text() must not be used'); }, body }, 2500);
    expect(out.length).toBe(2500);
    expect(pulled).toBeLessThan(10);
  });
  it('falls back to text() when there is no stream', async () => {
    expect(await readCapped({ text: async () => 'hello world' }, 5)).toBe('hello');
  });
  it('reads the Admin crawl-pause switch', async () => {
    const db = (v: unknown) => ({ query: async () => ({ rows: v === undefined ? [] : [{ value: v }] }) });
    expect(await crawlPaused(db(true))).toBe(true);
    expect(await crawlPaused(db({ paused: true }))).toBe(true);
    expect(await crawlPaused(db(false))).toBe(false);
    expect(await crawlPaused(db(undefined))).toBe(false);
  });
});
