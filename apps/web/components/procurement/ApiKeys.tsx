'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, day } from './api';

/** Self-serve API keys: create (shown once), list with usage, revoke. */
type Key = { id: string; name: string; prefix: string; status: string; daily_limit: number; per_minute: number; created_at: string; last_used_at: string | null; used_today: number; used_30d: number };

export function ApiKeys() {
  const [keys, setKeys] = useState<Key[] | null>(null); const [signedOut, setSignedOut] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setKeys(await api<Key[]>('developer/keys')); } catch (e) { if ((e as ApiError).status === 401) setSignedOut(true); else setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (signedOut) return (
    <div className="card space-y-3"><p className="text-sm text-ink-600">Sign in with a BuySense account to create API keys. It's free during the beta.</p>
      <div className="flex gap-2"><Link href="/account/login?next=/developers/keys" className="btn-primary">Sign in</Link>
        <Link href="/account/signup?next=/developers/keys" className="btn-ghost">Create an account</Link></div></div>
  );
  if (!keys) return err ? <p role="alert" className="text-danger">{err}</p> : <p className="text-ink-500">Loading…</p>;
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(''); setFresh(null);
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    try { const r = await api<{ key: string }>('developer/keys', { body: { name } }); setFresh(r.key); (e.target as HTMLFormElement).reset(); void load(); }
    catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <form onSubmit={create} className="card flex flex-wrap items-end gap-2">
        <label className="text-sm">Key name<input name="name" required maxLength={60} placeholder="My shopping agent" className="input mt-1" /></label>
        <button disabled={busy} className="btn-primary">{busy ? 'Creating…' : 'Create key'}</button>
        {err && <p role="alert" className="w-full text-sm text-danger">{err}</p>}
      </form>
      {fresh && (
        <div className="card border-teal-700">
          <p className="text-sm font-semibold">Your new key. Copy it now: it is shown only once.</p>
          <code className="mt-2 block break-all rounded bg-ink-50 p-2 text-sm">{fresh}</code>
          <button className="btn-ghost mt-2" onClick={() => void navigator.clipboard?.writeText(fresh)}>Copy</button>
        </div>
      )}
      {keys.length === 0 ? <p className="text-sm text-ink-500">No keys yet.</p> : (
        <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="text-ink-500"><tr><th className="py-1 pr-3">Name</th><th className="pr-3">Key</th><th className="pr-3">Today</th><th className="pr-3">30 days</th><th className="pr-3">Last used</th><th /></tr></thead>
          <tbody>{keys.map((k) => (
            <tr key={k.id} className="border-t border-ink-100">
              <td className="py-2 pr-3">{k.name}</td><td className="pr-3"><code>{k.prefix}…</code></td>
              <td className="pr-3">{k.used_today} / {k.daily_limit}</td><td className="pr-3">{k.used_30d}</td><td className="pr-3">{k.last_used_at ? day(k.last_used_at) : 'never'}</td>
              <td>{k.status === 'active' ? <button className="btn-ghost" onClick={async () => { if (confirm(`Revoke "${k.name}"? Apps using it stop working.`)) { await api(`developer/keys/${k.id}/revoke`, { body: {} }).catch(() => null); void load(); } }}>Revoke</button> : <span className="text-ink-500">revoked</span>}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      <p className="text-xs text-ink-500">Free beta: {keys[0]?.daily_limit ?? 1000} calls a day and {keys[0]?.per_minute ?? 60} a minute per key, up to 3 active keys. See the <Link href="/developers/docs" className="underline">API and MCP docs</Link>.</p>
    </div>
  );
}
