import { describe, it, expect } from 'vitest';
import { msUntilGrid } from '../aligned.mjs';

describe('clock-grid timers (24 Dec, Neon idle gaps)', () => {
  const at = (s) => new Date(`2026-12-24T${s}Z`);
  it('waits until the next 5-minute mark plus the offset', () => {
    expect(msUntilGrid(at('06:03:00'), 5 * 60_000, 20_000)).toBe(2 * 60_000 + 20_000); // fires 06:05:20
    expect(msUntilGrid(at('06:05:10'), 5 * 60_000, 20_000)).toBe(10_000);             // fires 06:05:20
    expect(msUntilGrid(at('06:05:20'), 5 * 60_000, 20_000)).toBe(5 * 60_000);         // just fired: next 06:10:20
  });
  it('page counts land 30 s after each quarter hour', () => {
    expect(msUntilGrid(at('06:14:00'), 15 * 60_000, 30_000)).toBe(90_000);            // 06:15:30
    expect(msUntilGrid(at('06:16:00'), 15 * 60_000, 30_000)).toBe(14.5 * 60_000);     // 06:30:30
  });
});
