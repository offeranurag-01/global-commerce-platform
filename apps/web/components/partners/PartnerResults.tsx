'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { countryName } from '@gacp/core';
import { ApiError, api, day } from '../procurement/api';
import { ShareBar } from '../share/ShareBar';

type Mine = { partner: null } | { partner: { name: string; code: string; status: string }; link: string; written: number; requests: { sentAt: string; country: string | null; quotes: number; stage: string }[] };
/** What came through a partner's link. Clients' texts and prices are not shown here. */
export function PartnerResults() {
  const [m, setM] = useState<Mine | null>(null); const [err, setErr] = useState<'out' | string>('');
  useEffect(() => { api<Mine>('consultants/mine').then(setM).catch((e) => setErr((e as ApiError).status === 401 ? 'out' : (e as Error).message)); }, []);
  if (err === 'out') return <div className="card space-y-3"><p className="text-sm text-ink-600">Sign in with the email you joined the partner programme with. No password yet? Create an account with the same email.</p><div className="flex gap-2"><Link href="/account/login?next=/partners/results" className="btn-primary">Sign in</Link><Link href="/account/signup?next=/partners/results" className="btn-ghost">Create an account</Link></div></div>;
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!m) return <p className="text-ink-500">Loading…</p>;
  if (!m.partner) return <div className="card space-y-3"><p className="text-sm text-ink-600">There is no partner account with this email. Joining is free.</p><div className="flex flex-wrap gap-2"><Link href="/partners/consultants" className="btn-primary">Join as a partner</Link><Link href="/affiliates/me" className="btn-ghost">I share shop products</Link></div></div>;
  return (
    <div className="space-y-6">
      <div className="card space-y-3 text-sm">
        <p>{m.partner.name}, code <strong>{m.partner.code}</strong>{m.partner.status === 'pending' ? '. We are still checking your account; your link already works.' : m.partner.status === 'suspended' ? '. Your account is paused, so new requests are not linked to you. Please email info@buysense.online or WhatsApp +91 91515 54418.' : ', verified.'}</p>
        {m.partner.status !== 'suspended' && <><p className="break-all">Your link: <a className="underline" href={m.link}>{m.link}</a></p><ShareBar url={m.link} text="Tell BuySense what your business needs to buy. Suppliers are searched free." campaign="partner" /></>}
      </div>
      <div className="card text-sm">
        <h2 className="text-lg">Requests through your link: {m.requests.length}</h2>
        {m.written > 0 && <p className="mt-1 text-ink-600">Needs you described to us in writing: {m.written}</p>}
        {!m.requests.length ? <p className="mt-2 text-ink-600">None yet. Send your link to a client who needs to buy something.</p> :
          <div className="mt-3 overflow-x-auto"><table className="w-full text-left"><thead className="text-ink-500"><tr><th className="py-1 pr-3">Sent</th><th className="pr-3">Deliver to</th><th className="pr-3">Quotes</th><th>Stage</th></tr></thead>
            <tbody>{m.requests.map((r, i) => <tr key={i} className="border-t border-ink-100"><td className="py-2 pr-3">{day(r.sentAt)}</td><td className="pr-3">{r.country ? countryName(r.country) : '-'}</td><td className="pr-3">{r.quotes}</td><td>{r.stage}</td></tr>)}</tbody></table></div>}
        <p className="mt-3 text-xs text-ink-500">Your share is agreed in writing for each deal and paid after BuySense has received its fee. A stage here is not a payment.</p>
      </div>
    </div>
  );
}
