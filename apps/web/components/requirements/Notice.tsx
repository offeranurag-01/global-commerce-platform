'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, api } from '../procurement/api';

type State = { k: 'loading' } | { k: 'signedOut' } | { k: 'notRegistered' } | { k: 'error'; m: string } | { k: 'ok'; buyer: string | null; noticeUrl: string | null };
/** The official notice of a public tender, for registered businesses. */
export function Notice({ id }: { id: string }) {
  const [s, setS] = useState<State>({ k: 'loading' });
  useEffect(() => { api<{ buyer: string | null; noticeUrl: string | null }>(`supplier/requirements/${id}`).then((r) => setS({ k: 'ok', ...r })).catch((e) => { const st = (e as ApiError).status; setS(st === 401 ? { k: 'signedOut' } : st === 403 ? { k: 'notRegistered' } : { k: 'error', m: (e as Error).message }); }); }, [id]);
  const next = encodeURIComponent(`/requirements/${id}`);
  if (s.k === 'loading') return <p role="status" className="text-sm text-ink-500">Loading…</p>;
  if (s.k === 'error') return <p role="alert" className="text-sm text-danger">{s.m}</p>;
  if (s.k === 'ok') return (
    <div className="card space-y-2 text-sm">
      <h2 className="text-lg">Official notice</h2>
      {s.buyer && <p><strong>Public buyer:</strong> {s.buyer}</p>}
      {s.noticeUrl ? <a className="btn-primary" href={s.noticeUrl} target="_blank" rel="noopener noreferrer nofollow">Open the official notice</a> : <p>The source gives no direct link for this notice. Search for the title on the source&apos;s own site.</p>}
      <p className="text-ink-600">You bid with the public buyer directly, under its own rules.</p>
    </div>);
  return (
    <div className="card space-y-3">
      <h2 className="text-lg">See the buyer and the official notice</h2>
      <p className="text-sm text-ink-600">This is a public tender. {s.k === 'signedOut' ? 'Registered businesses open the buyer’s name and official link here, and see other needs that match what they sell. Registering is free.' : 'You are signed in. Register your business (free) to open it.'}</p>
      <div className="flex flex-wrap gap-2">{s.k === 'signedOut'
        ? <><Link className="btn-primary" href={`/account/signup?next=${encodeURIComponent('/supplier')}`}>Register free</Link><Link className="btn-ghost" href={`/account/login?next=${next}`}>I have an account</Link></>
        : <Link className="btn-primary" href="/supplier">Register my business</Link>}</div>
    </div>);
}
