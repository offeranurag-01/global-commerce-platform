'use client';
import { useMemo, useState } from 'react';
import { CALCULATORS } from '@/lib/calc';

export function Calculator({ slug }: { slug: string }) {
  const calc = CALCULATORS[slug]!;
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(calc.fields.map((f) => [f.key, f.default])));
  const rows = useMemo(() => { try { return calc.compute(v); } catch { return []; } }, [calc, v]);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form className="card space-y-4" onSubmit={(e) => e.preventDefault()}>
        {calc.fields.map((f) => (
          <div key={f.key}>
            <label htmlFor={f.key} className="label">{f.label}{f.unit ? ` (${f.unit})` : ''}</label>
            {f.type === 'select' ? (
              <select id={f.key} className="input" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
            ) : f.type === 'list' ? (
              <textarea id={f.key} className="input min-h-28 font-mono" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
            ) : (
              <input id={f.key} className="input tabular" inputMode="decimal" type={f.type === 'number' ? 'number' : 'text'} step="any" min={f.min ?? 0} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
            )}
            {f.help && <p className="mt-1 text-xs text-ink-500">{f.help}</p>}
          </div>
        ))}
      </form>
      <div className="card" aria-live="polite">
        <h2 className="text-lg">Result</h2>
        <dl className="mt-3 divide-y divide-ink-100">
          {rows.map((r, i) => (
            <div key={i} className="flex justify-between gap-4 py-2">
              <dt className="text-ink-600">{r.label}</dt>
              <dd className={`tabular text-right ${r.strong ? 'font-semibold text-teal-700' : ''}`}>{r.value}</dd>
            </div>
          ))}
        </dl>
        {calc.note && <p className="mt-4 text-xs text-ink-500">{calc.note}</p>}
      </div>
    </div>
  );
}
