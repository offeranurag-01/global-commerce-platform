'use client';
import { useState } from 'react';
import { buildIcs, type Reminder } from '@/lib/ics';

/** T38: reminders go into the user's own calendar; nothing is stored on our servers. */
export function RenewalReminder() {
  const blank = (): Reminder => ({ name: '', renewsOn: '', amount: '', daysBefore: 7, repeat: 'yearly' });
  const [rows, setRows] = useState<Reminder[]>([blank()]);
  const set = (i: number, k: keyof Reminder, v: string | number) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const valid = rows.filter((r) => r.name.trim() && r.renewsOn);
  return (
    <div className="card space-y-4">
      {rows.map((r, i) => (
        <fieldset key={i} className="grid gap-2 md:grid-cols-5">
          <legend className="sr-only">Subscription {i + 1}</legend>
          <input aria-label="Subscription name" placeholder="Subscription (e.g. Netflix)" className="input md:col-span-2" value={r.name} onChange={(e) => set(i, 'name', e.target.value)} />
          <input aria-label="Renewal date" type="date" className="input" value={r.renewsOn} onChange={(e) => set(i, 'renewsOn', e.target.value)} />
          <input aria-label="Amount" placeholder="Amount (optional)" className="input" value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} />
          <div className="flex gap-2">
            <select aria-label="Repeats" className="input" value={r.repeat} onChange={(e) => set(i, 'repeat', e.target.value)}><option value="yearly">Yearly</option><option value="monthly">Monthly</option><option value="none">Once</option></select>
            <input aria-label="Days before" type="number" min={0} max={60} className="input w-20" value={r.daysBefore} onChange={(e) => set(i, 'daysBefore', Number(e.target.value))} />
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={() => setRows([...rows, blank()])}>Add another</button>
        <button type="button" className="btn-primary" disabled={!valid.length} onClick={() => {
          const url = URL.createObjectURL(new Blob([buildIcs(valid)], { type: 'text/calendar' }));
          const a = document.createElement('a'); a.href = url; a.download = 'renewal-reminders.ics'; a.click(); URL.revokeObjectURL(url);
        }}>Download calendar reminders ({valid.length})</button>
      </div>
      <p className="text-xs text-ink-500">Opens in Google Calendar, Apple Calendar or Outlook, with an alert the chosen number of days before each renewal. Nothing is sent to or stored by BuySense.</p>
    </div>
  );
}
