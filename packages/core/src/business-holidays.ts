/**
 * Christmas and New Year sending calendar for automatic cold emails and their follow-ups.
 * Owner 23 Dec 2026 13:45-13:47 UTC: "In us now almost holiday started so we can't expect any reply till 5th Jan",
 * then "Start sending us emails from 2nd Jan" and "Untill then try other all countries".
 * - US: held until 1 Jan; from 2 Jan a small daily allowance that grows each day, so held emails spread out.
 * - UK, Ireland, Canada, Australia, New Zealand: only their public holidays and the weekends of the season are skipped.
 * - Countries where Christmas and New Year are public holidays: those days only.
 * - Everyone else (India, the Gulf, most of Asia and Africa): no change.
 * Nothing is cancelled: a held email goes out on the next working day, within the normal caps. Dates are UTC.
 */
const LONG_HOLD = ['US'];
const SEASON_WEEKENDS = ['GB', 'IE', 'CA', 'AU', 'NZ'];
const CHRISTMAS_DAYS = [
  'PH', 'PG', 'FJ', 'TL',
  'KE', 'NG', 'GH', 'UG', 'TZ', 'RW', 'ZM', 'ZW', 'MW', 'BW', 'NA', 'LS', 'SZ', 'CM', 'CD', 'CG', 'AO', 'MZ', 'SL', 'LR', 'GM',
  'MX', 'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'CU', 'DO', 'JM', 'TT', 'BS', 'BB', 'HT', 'BZ',
  'BR', 'AR', 'CL', 'CO', 'PE', 'EC', 'BO', 'PY', 'UY', 'VE', 'GY', 'SR',
];

let calendarOn = true;
/** Tests of other outreach rules run on fixed December dates; they switch the calendar off (apps/worker/test/setup.ts). */
export function setHolidayCalendarForTests(on: boolean): void { calendarOn = on; }

const md = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const inSeason = (d: Date) => md(d) >= '12-22' || md(d) <= '01-04';
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Boxing Day substitute: when 25 or 26 Dec falls on a weekend, the next free weekday is a public holiday (UK, CA, AU, NZ). */
function substituteDays(year: number): string[] {
  const out: string[] = []; const taken = new Set<string>();
  for (const day of [25, 26]) {
    const d = new Date(Date.UTC(year, 11, day)); const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) {
      const s = new Date(d); do { s.setUTCDate(s.getUTCDate() + 1); } while ([0, 6].includes(s.getUTCDay()) || taken.has(iso(s)) || [25, 26].includes(s.getUTCDate()) && s.getUTCMonth() === 11);
      taken.add(iso(s)); out.push(md(s));
    }
  }
  return out;
}

/** Why a country's offices are closed on this date (and emails to it wait), or null when they are open. */
export function businessHoliday(country: string | null | undefined, now: Date): { label: string; until: string } | null {
  if (!calendarOn) return null;
  const cc = String(country ?? '').toUpperCase(); const m = md(now);
  const yearEnd = now.getUTCMonth() === 11 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  if (LONG_HOLD.includes(cc) && (m >= '12-22' || m <= '01-01')) return { label: 'Christmas and New Year break (owner: US from 2 Jan)', until: `${yearEnd + 1}-01-01` };
  if (SEASON_WEEKENDS.includes(cc)) {
    const days = ['12-24', '12-25', '12-26', '12-31', '01-01', ...substituteDays(yearEnd), ...(cc === 'NZ' ? ['01-02'] : [])];
    if (days.includes(m)) return { label: 'public holiday', until: iso(now) };
    if (inSeason(now) && [0, 6].includes(now.getUTCDay())) return { label: 'weekend in the holiday season', until: iso(now) };
  }
  if (CHRISTMAS_DAYS.includes(cc) && ['12-24', '12-25', '12-26', '12-31', '01-01', '01-02'].includes(m)) return { label: 'public holiday', until: iso(now) };
  return null;
}

/**
 * After the long hold, emails to that country restart slowly so the held follow-ups spread over several days
 * (coordinator 23 Dec: a small batch on the 2-3 Jan weekend, more from Monday 4 Jan). null = no extra limit.
 */
export function restartDailyLimit(country: string | null | undefined, now: Date): number | null {
  if (!calendarOn || !LONG_HOLD.includes(String(country ?? '').toUpperCase())) return null;
  const limits: Record<string, number> = { '01-02': 20, '01-03': 20, '01-04': 60, '01-05': 100, '01-06': 140 };
  return limits[md(now)] ?? null;
}

/** The countries from a list whose offices are open today. */
export const workingCountries = (countries: string[], now: Date): string[] => countries.filter((c) => !businessHoliday(c, now));
/** The countries from a list that are closed today (their emails wait). */
export const closedCountries = (countries: string[], now: Date): string[] => countries.filter((c) => !!businessHoliday(c, now));

/**
 * Owner 25 Dec 2026 (permanent): a buyer that posted a real requirement gets our first email the same day, or the next day at the
 * latest. So the short Christmas and New Year closures do not hold those buyers' first emails; only the long US hold still does.
 * General first emails and follow-ups keep waiting for the country to reopen.
 */
export const askedBuyerPassCountries = (countries: string[], now: Date): string[] =>
  closedCountries(countries, now).filter((c) => !LONG_HOLD.includes(c.toUpperCase()));
