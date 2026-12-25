import { describe, it, expect } from 'vitest';
import { tickNeeded } from '../src/tick.js';

const schedules = [{ code: 'A52', schedule: '*/15 * * * *', timezone: 'UTC' }, { code: 'A36', schedule: '45 * * * *', timezone: 'UTC' }];
const at = new Date('2026-12-23T12:00:30Z').getTime();
const last = { at, doneAt: at + 60_000, schedules };

describe('tickNeeded (23 Dec: let the database sleep between agent windows)', () => {
  it('skips the database when nothing is due', () => {
    expect(tickNeeded(last, new Date('2026-12-23T12:05:30Z'))).toBe(false);
    expect(tickNeeded(last, new Date('2026-12-23T12:14:59Z'))).toBe(false);
  });
  it('ticks when an agent window has come round', () => {
    expect(tickNeeded(last, new Date('2026-12-23T12:15:10Z'))).toBe(true);
  });
  it('ticks for retries, deferred work, run-now requests, other database use and the hourly sweep', () => {
    const now = new Date('2026-12-23T12:05:30Z');
    expect(tickNeeded({ ...last, retryPending: true }, now)).toBe(true);
    expect(tickNeeded({ ...last, deferred: 2 }, now)).toBe(true);
    expect(tickNeeded(last, now, { requested: true })).toBe(true);
    expect(tickNeeded(last, now, { dbUsedAt: at + 3 * 60_000 })).toBe(true);
    expect(tickNeeded(last, now, { dbUsedAt: at + 30_000 })).toBe(false); // the tick's own queries
    expect(tickNeeded({ ...last, schedules: [{ code: 'A01', schedule: '0 2 * * *', timezone: 'UTC' }] }, new Date('2026-12-23T13:00:31Z'))).toBe(true);
  });
  it('ticks on the first run and after a skipped tick (no schedules known)', () => {
    expect(tickNeeded(null, new Date())).toBe(true);
    expect(tickNeeded({ at }, new Date())).toBe(true);
  });
});
