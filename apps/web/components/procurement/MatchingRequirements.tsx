'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { countryName } from '@gacp/core';
import { api } from './api';
import { closing, KIND_LABEL, type Requirement } from '@/lib/requirements';

type Mine = { alerts: boolean; canAlert: boolean; needsCategories: boolean; total: number; items: (Requirement & { because: string[] })[] };
/** Open requirements that share a word with what this business sells: the reason to look in again. */
export function MatchingRequirements() {
  const [m, setM] = useState<Mine | null>(null); const [err, setErr] = useState(false);
  useEffect(() => { api<Mine>('supplier/requirements').then(setM).catch(() => setErr(true)); }, []);
  async function alerts(on: boolean) { try { await api('supplier/tender-alerts', { method: 'PUT', body: { on } }); setM((x) => x && { ...x, alerts: on }); } catch { setErr(true); } }
  return (
    <div className="card space-y-3">
      <h2 className="text-lg">Open requirements that match what you sell</h2>
      {err ? <p role="alert" className="text-sm text-danger">This list can&apos;t be loaded right now. Please refresh the page.</p> : !m ? <p className="text-sm text-ink-500">Loading…</p>
        : m.needsCategories ? <p className="text-sm text-ink-600">Upload your catalogue below, so that we know what to match. Until then, <Link className="link" href="/requirements">see all open requirements</Link>.</p>
        : !m.total ? <p className="text-sm text-ink-600">Nothing open matches today. New ones are added every day. <Link className="link" href="/requirements">See all open requirements</Link>.</p> : <>
          <p className="text-sm text-ink-600">{m.total} match{m.total === 1 ? 'es' : ''} today by words in your categories and catalogue. You bid for a public tender with the buyer directly; a private request goes through BuySense.</p>
          <ul className="divide-y divide-line">{m.items.map((r) => <li key={r.id} className="py-2 text-sm"><Link className="font-semibold underline-offset-2 hover:underline" href={`/requirements/${r.id}`}>{r.title}</Link><p className="text-ink-600">{KIND_LABEL[r.kind]} · {r.country ? `${countryName(r.country)} · ` : ''}closes {closing(r.closesAt)} · matches: {r.because.join(', ')}</p></li>)}</ul>
          <Link className="link text-sm" href="/requirements">See all open requirements</Link></>}
      {m?.canAlert && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={m.alerts} onChange={(e) => void alerts(e.target.checked)} />Email me new public tenders that match, at most one email a day</label>}
    </div>
  );
}
