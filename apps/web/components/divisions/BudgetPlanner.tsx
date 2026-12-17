'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { BudgetPlan } from '@gacp/core';

const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];
const m = (n: number, c: string) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).format(n); } catch { return `${c} ${n.toFixed(2)}`; } };

/** AI budget manager: budget + list → the cheapest real offer per item from our catalogue, filled in the order you list them. */
export function BudgetPlanner({ defaultCurrency = 'USD', country }: { defaultCurrency?: string; country?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'err'>('idle'); const [msg, setMsg] = useState(''); const [plan, setPlan] = useState<BudgetPlan | null>(null);
  return (
    <div className="space-y-6">
      <form className="card space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setState('sending'); setPlan(null);
        const f = new FormData(e.currentTarget);
        const items = String(f.get('items') ?? '').split('\n').map((x) => x.trim()).filter((x) => x.length >= 2).slice(0, 10);
        const r = await fetch('/api/ai/budget-plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ budget: Number(f.get('budget')), currency: f.get('currency'), country, items }) });
        const d = await r.json().catch(() => null);
        if (r.ok) { setPlan(d); setState('idle'); } else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
      }}>
        <h2 className="text-lg">Plan a purchase within your budget</h2>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div><label className="label" htmlFor="bp-budget">Total budget</label><input id="bp-budget" name="budget" type="number" min={1} step="any" required className="input" /></div>
          <div><label className="label" htmlFor="bp-cur">Currency</label><select id="bp-cur" name="currency" defaultValue={CURRENCIES.includes(defaultCurrency) ? defaultCurrency : 'USD'} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
        </div>
        <label className="label" htmlFor="bp-items">What do you need? One item per line, most important first (max 10)</label>
        <textarea id="bp-items" name="items" required rows={5} className="input" placeholder={'office chair\ndesk lamp\nwireless mouse'} />
        <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Planning…' : 'Make my plan'}</button>
        {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
      </form>
      {plan && (
        <section className="card" aria-live="polite">
          <h2 className="text-lg">Your plan: {m(plan.total, plan.currency)} of {m(plan.budget, plan.currency)} <span className="text-base font-normal text-ink-500">({m(plan.remaining, plan.currency)} left)</span></h2>
          {plan.chosen.length > 0 && <ul className="mt-3 divide-y divide-ink-50 text-sm">{plan.chosen.map((c) => (
            <li key={c.need} className="flex flex-wrap justify-between gap-2 py-2"><span><span className="text-ink-500">{c.need}:</span> <Link href={`/p/${c.option.slug}`} className="text-teal-700 underline">{c.option.title}</Link>{c.option.store ? ` at ${c.option.store}` : ''}</span><span className="tabular">{m(c.cost, plan.currency)}{c.option.shipping ? ' incl. shipping' : ''}</span></li>))}</ul>}
          {plan.overBudget.length > 0 && <p className="mt-3 text-sm text-ink-700">Did not fit: {plan.overBudget.map((c) => `${c.need} (cheapest ${m(c.cost, plan.currency)})`).join(', ')}.</p>}
          {plan.notFound.length > 0 && <p className="mt-2 text-sm text-ink-700">Not in our catalogue in {plan.currency} yet: {plan.notFound.join(', ')}. <Link href="/assistant#find-it" className="text-teal-700 underline">Ask our agents to find it</Link>.</p>}
          <p className="mt-3 text-xs text-ink-500">Prices come from our partner stores and change often; shipping is included only where the store states it, and taxes may be added at checkout. Nothing is bought for you.</p>
        </section>
      )}
    </div>
  );
}
