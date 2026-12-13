/** Builds an RFC 5545 calendar file with one all-day event and an alarm N days before. */
export interface Reminder { name: string; renewsOn: string; amount?: string; daysBefore: number; repeat: 'none' | 'monthly' | 'yearly' }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const ymd = (d: string) => d.replace(/-/g, '');

export function buildIcs(items: Reminder[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ev = items.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.renewsOn) && r.name.trim()).map((r, i) => {
    const end = new Date(`${r.renewsOn}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
    return [
      'BEGIN:VEVENT', `UID:${stamp}-${i}@buysense.online`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(r.renewsOn)}`, `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replace(/-/g, '')}`,
      `SUMMARY:${esc(`${r.name} renews${r.amount ? ` (${r.amount})` : ''}`)}`,
      ...(r.repeat === 'monthly' ? ['RRULE:FREQ=MONTHLY'] : r.repeat === 'yearly' ? ['RRULE:FREQ=YEARLY'] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${r.name} renews in ${r.daysBefore} days: cancel or switch plans now if you don't need it`)}`,
      `TRIGGER:-P${Math.max(0, Math.min(60, Math.floor(r.daysBefore)))}D`, 'END:VALARM', 'END:VEVENT',
    ].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BuySense//Renewal reminders//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR', ''].join('\r\n');
}
