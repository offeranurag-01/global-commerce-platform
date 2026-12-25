import { describe, it, expect } from 'vitest';
import { businessHoliday, workingCountries, closedCountries, restartDailyLimit } from '../src/business-holidays.js';
const at = (d: string) => new Date(`${d}T12:00:00Z`);

describe('Christmas and New Year sending calendar (owner 23 Dec: US from 2 Jan, all other countries until then)', () => {
  it('US held from 22 Dec to 1 Jan, then restarts slowly from Saturday 2 Jan', () => {
    for (const d of ['2026-12-23', '2026-12-28', '2026-12-29', '2027-01-01']) expect(businessHoliday('US', at(d))?.until).toBe('2027-01-01');
    expect(businessHoliday('US', at('2027-01-02'))).toBeNull();
    expect(restartDailyLimit('US', at('2027-01-02'))).toBe(20);
    expect(restartDailyLimit('US', at('2027-01-04'))).toBe(60);
    expect(restartDailyLimit('US', at('2027-01-07'))).toBeNull();
    expect(restartDailyLimit('IN', at('2027-01-02'))).toBeNull();
  });
  it('UK, Canada, Australia: only public holidays and season weekends (2026: Boxing Day substitute Mon 28 Dec)', () => {
    expect(businessHoliday('GB', at('2026-12-23'))).toBeNull();
    expect(businessHoliday('GB', at('2026-12-25'))?.label).toBe('public holiday');
    expect(businessHoliday('CA', at('2026-12-28'))?.label).toBe('public holiday');
    expect(businessHoliday('AU', at('2026-12-29'))).toBeNull();
    expect(businessHoliday('GB', at('2027-01-02'))?.label).toBe('weekend in the holiday season');
    expect(businessHoliday('GB', at('2027-01-04'))).toBeNull();
    expect(businessHoliday('GB', at('2027-01-09'))).toBeNull();
  });
  it('the Philippines and Kenya skip only Christmas and New Year days', () => {
    expect(businessHoliday('PH', at('2026-12-25'))).not.toBeNull();
    expect(businessHoliday('KE', at('2027-01-01'))).not.toBeNull();
    expect(businessHoliday('PH', at('2026-12-28'))).toBeNull();
  });
  it('India, the Gulf and Southeast Asia keep working', () => {
    for (const c of ['IN', 'AE', 'SA', 'QA', 'OM', 'SG', 'MY', 'ID', 'TH', 'BD']) expect(businessHoliday(c, at('2026-12-25'))).toBeNull();
    expect(workingCountries(['US', 'IN', 'GB', 'AE'], at('2026-12-29'))).toEqual(['IN', 'GB', 'AE']);
    expect(closedCountries(['US', 'IN', 'GB', 'AE'], at('2026-12-29'))).toEqual(['US']);
  });
});
