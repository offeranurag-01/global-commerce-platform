'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { COUNTRIES, SERVED_COUNTRIES } from '@gacp/core';
import { post } from './AuthForms';

/** Buyer dashboard: everything here comes from the buyer's own records; empty sections say so plainly. */

type Profile = { email: string; name: string | null; phone: string | null; country: string | null; currency: string | null; memberSince: string; marketing: boolean };
type Order = { id: string; reference: string; status: string; currency_code: string; subtotal: number; shipping: number; discount: number; total: number; created_at: string;
  paid_at: string | null; shipped_at: string | null; delivered_at: string | null; items: { title: string; slug: string; quantity: number; unit_price: number; buy_again_offer: string | null; current_price: number | null }[];
  tracking: { carrier: string | null; tracking_number: string; tracking_url: string | null; status: string | null }[] };
type Address = { id: string; label: string; isDefault: boolean; name?: string; line1?: string; line2?: string; city?: string; region?: string; postalCode?: string; country?: string; phone?: string };
type Alert = { id: string; kind: string; target_price: number | null; currency_code: string | null; created_at: string; title: string; slug: string };
type Rewards = { vouchers: { code: string; amount: number; currency_code: string; status: string; expires_at: string }[]; referralCode: string | null; referralLink: string | null };

const TABS = [['overview', 'Overview'], ['orders', 'Orders'], ['profile', 'Profile'], ['addresses', 'Addresses'], ['alerts', 'Price alerts'], ['rewards', 'Rewards'], ['security', 'Security']] as const;
type Tab = typeof TABS[number][0];

const money = (n: number, c: string) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).format(n); } catch { return `${c} ${n.toFixed(2)}`; } };
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const STATUS: Record<string, string> = { payment_pending: 'Awaiting payment', paid: 'Paid, preparing', fulfilment_pending: 'Preparing', forwarded: 'Ordered from supplier', shipped: 'Shipped',
  delivered: 'Delivered', cancelled: 'Cancelled', refund_pending: 'Refund in progress', refunded: 'Refunded', partially_refunded: 'Partly refunded', disputed: 'Under review' };

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api/account/${path}`, { credentials: 'same-origin', cache: 'no-store' });
  if (res.status === 401) throw Object.assign(new Error('signed out'), { status: 401 });
  if (!res.ok) throw new Error('Could not load this section. Please refresh.');
  return res.json();
}

function Msg({ ok, err }: { ok?: string; err?: string }) {
  return <>{ok && <p className="text-sm text-success">{ok}</p>}{err && <p role="alert" className="text-sm text-danger">{err}</p>}</>;
}

export function Dashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [me, setMe] = useState<Profile | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [loadErr, setLoadErr] = useState('');

  const signedOut = useCallback(() => { document.cookie = 'bs_in=; path=/; max-age=0'; router.replace('/account/login?next=/account'); }, [router]);
  const load = useCallback(async () => {
    try {
      const [p, o, a, al, r] = await Promise.all([get<Profile>('me'), get<Order[]>('orders'), get<Address[]>('addresses'), get<Alert[]>('alerts'), get<Rewards>('rewards')]);
      setMe(p); setOrders(o); setAddresses(a); setAlerts(al); setRewards(r);
    } catch (e) { if ((e as { status?: number }).status === 401) signedOut(); else setLoadErr((e as Error).message); }
  }, [signedOut]);
  useEffect(() => { const h = location.hash.slice(1); if (TABS.some(([k]) => k === h)) setTab(h as Tab); void load(); }, [load]);
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', `#${t}`); };

  if (loadErr) return <p className="text-danger">{loadErr}</p>;
  if (!me) return <p className="text-ink-500">Loading your account…</p>;

  return (
    <div className="grid gap-6 md:grid-cols-[200px_1fr]">
      <nav aria-label="Account" className="flex gap-1 overflow-x-auto md:flex-col">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => go(k)} aria-current={tab === k ? 'page' : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium ${tab === k ? 'bg-teal-700 text-white' : 'hover:bg-ink-50'}`}>{label}</button>
        ))}
        <Link href="/account/rfqs" className="whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-ink-50">My RFQs</Link>
        <Link href="/affiliates/me" className="whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-ink-50">Affiliate panel</Link>
        <button onClick={async () => { await post('logout', {}).catch(() => null); document.cookie = 'bs_in=; path=/; max-age=0'; router.replace('/'); router.refresh(); }}
          className="whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm text-ink-600 hover:bg-ink-50">Sign out</button>
      </nav>
      <section>
        {tab === 'overview' && <Overview me={me} orders={orders ?? []} addresses={addresses ?? []} alerts={alerts ?? []} rewards={rewards} go={go} />}
        {tab === 'orders' && <Orders orders={orders ?? []} />}
        {tab === 'profile' && <ProfileForm me={me} onSaved={setMe} />}
        {tab === 'addresses' && <Addresses list={addresses ?? []} onChange={setAddresses} defaultCountry={me.country ?? 'US'} />}
        {tab === 'alerts' && <Alerts list={alerts ?? []} onChange={setAlerts} />}
        {tab === 'rewards' && <RewardsView r={rewards} />}
        {tab === 'security' && <Security onDeleted={() => { document.cookie = 'bs_in=; path=/; max-age=0'; router.replace('/'); router.refresh(); }} />}
      </section>
    </div>
  );
}

function Overview({ me, orders, addresses, alerts, rewards, go }: { me: Profile; orders: Order[]; addresses: Address[]; alerts: Alert[]; rewards: Rewards | null; go: (t: Tab) => void }) {
  const active = orders.filter((o) => !['delivered', 'cancelled', 'refunded'].includes(o.status));
  const vouchers = rewards?.vouchers.filter((v) => v.status === 'active') ?? [];
  const tiles: [string, number, Tab][] = [['Orders', orders.length, 'orders'], ['In progress', active.length, 'orders'], ['Price alerts', alerts.length, 'alerts'], ['Active vouchers', vouchers.length, 'rewards']];
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl">Hello{me.name ? `, ${me.name.split(' ')[0]}` : ''}</h2>
        <p className="text-sm text-ink-600">Signed in as {me.email} · member since {date(me.memberSince)}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([label, n, t]) => (
          <button key={label} onClick={() => go(t)} className="card text-left hover:border-teal-700">
            <span className="block text-2xl font-semibold">{n}</span><span className="text-sm text-ink-600">{label}</span>
          </button>
        ))}
      </div>
      <BuyAgain orders={orders} />
      <div className="card">
        <h3 className="text-base">Latest order</h3>
        {orders[0] ? <OrderCard o={orders[0]} /> : <p className="mt-2 text-sm text-ink-600">No orders yet. Orders you place with this email appear here, including ones from before you signed up. <Link href="/" className="text-teal-700 underline">Start shopping</Link></p>}
      </div>
      {!addresses.length && <p className="text-sm text-ink-600">Tip: <button onClick={() => go('addresses')} className="text-teal-700 underline">save a delivery address</button> for faster checkout.</p>}
      <p className="text-xs text-ink-500">Purchases made on partner stores (Amazon, other merchants) are handled by those stores and don&apos;t appear here.</p>
    </div>
  );
}

/** Repeat purchasing (owner item 11): things this buyer bought before, one click back to checkout at today's price. */
function BuyAgain({ orders }: { orders: Order[] }) {
  const seen = new Set<string>();
  const items = orders.filter((o) => !['cancelled', 'refunded', 'payment_pending'].includes(o.status))
    .flatMap((o) => o.items.map((i) => ({ ...i, currency: o.currency_code })))
    .filter((i) => !seen.has(i.slug) && seen.add(i.slug)).slice(0, 6);
  if (!items.length) return null;
  return (
    <div className="card">
      <h3 className="text-base">Buy again</h3>
      <ul className="mt-2 divide-y divide-ink-100 text-sm">
        {items.map((i) => (
          <li key={i.slug} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <Link href={`/p/${i.slug}`} className="min-w-0 flex-1 hover:underline">{i.title}</Link>
            {i.buy_again_offer && i.current_price != null
              ? <Link href={`/checkout?offer=${i.buy_again_offer}&qty=${i.quantity}`} className="btn-primary whitespace-nowrap px-3 py-1.5 text-sm">Buy again · {money(i.current_price, i.currency)}</Link>
              : <span className="text-xs text-ink-500">Not available right now</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-ink-500">Today&apos;s price; delivery and the total are shown at checkout before you pay.</p>
    </div>
  );
}

function OrderCard({ o }: { o: Order }) {
  return (
    <div className="mt-2 space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">Order {o.reference}</span>
        <span className="rounded-full bg-ink-50 px-2 py-0.5 text-xs font-medium">{STATUS[o.status] ?? o.status}</span>
      </div>
      <p className="text-ink-600">Placed {date(o.created_at)}{o.shipped_at ? ` · shipped ${date(o.shipped_at)}` : ''}{o.delivered_at ? ` · delivered ${date(o.delivered_at)}` : ''}</p>
      <ul className="space-y-1">{o.items.map((i) => <li key={i.slug + i.title}><Link href={`/p/${i.slug}`} className="hover:underline">{i.title}</Link> × {i.quantity} · {money(i.unit_price * i.quantity, o.currency_code)}{i.buy_again_offer && !['payment_pending', 'cancelled'].includes(o.status) && <> · <Link href={`/checkout?offer=${i.buy_again_offer}&qty=${i.quantity}`} className="text-teal-700 underline">Buy again</Link></>}</li>)}</ul>
      <p>Delivery {money(o.shipping, o.currency_code)}{o.discount > 0 ? ` · discount −${money(o.discount, o.currency_code)}` : ''} · <strong>Total {money(o.total, o.currency_code)}</strong></p>
      {o.tracking.map((t) => (
        <p key={t.tracking_number}>Tracking: {t.carrier} {t.tracking_number}{t.tracking_url && <> · <a href={t.tracking_url} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline">Track parcel</a></>}</p>
      ))}
      <p className="text-xs text-ink-500">Need help? <Link href={`/legal/contact`} className="underline">Contact us</Link> and quote {o.reference}.</p>
    </div>
  );
}

function Orders({ orders }: { orders: Order[] }) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl">Your orders</h2>
      {orders.length === 0 && <p className="text-sm text-ink-600">No orders yet. <Link href="/" className="text-teal-700 underline">Start shopping</Link></p>}
      {orders.map((o) => <div key={o.id} className="card"><OrderCard o={o} /></div>)}
      <p className="text-xs text-ink-500">Returns and delivery times: <Link href="/legal/returns" className="underline">returns policy</Link> · <Link href="/legal/shipping" className="underline">shipping policy</Link>.</p>
    </div>
  );
}

function ProfileForm({ me, onSaved }: { me: Profile; onSaved: (p: Profile) => void }) {
  const [busy, setBusy] = useState(false); const [ok, setOk] = useState(''); const [err, setErr] = useState('');
  return (
    <form className="card max-w-xl space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setOk(''); setErr('');
      const f = new FormData(e.currentTarget);
      try { onSaved(await post('profile', { name: f.get('name'), phone: String(f.get('phone') ?? ''), country: f.get('country'), marketing: f.get('marketing') === 'on' }, 'PATCH')); setOk('Saved.'); }
      catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    }}>
      <h2 className="text-xl">Profile</h2>
      <label className="label" htmlFor="p-email">Email</label>
      <input id="p-email" value={me.email} disabled className="input bg-ink-50" />
      <label className="label" htmlFor="p-name">Full name</label>
      <input id="p-name" name="name" defaultValue={me.name ?? ''} required maxLength={120} className="input" autoComplete="name" />
      <label className="label" htmlFor="p-phone">Phone (optional)</label>
      <input id="p-phone" name="phone" type="tel" defaultValue={me.phone ?? ''} maxLength={20} className="input" autoComplete="tel" />
      <label className="label" htmlFor="p-country">Country</label>
      <select id="p-country" name="country" required defaultValue={me.country ?? ''} className="input">
        <option value="">Choose…</option>
        {SERVED_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
      <label className="flex items-start gap-2 text-sm text-ink-700"><input type="checkbox" name="marketing" defaultChecked={me.marketing} className="mt-1" /> Email me weekly deals and price drops</label>
      <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      <Msg ok={ok} err={err} />
    </form>
  );
}

function Addresses({ list, onChange, defaultCountry }: { list: Address[]; onChange: (a: Address[]) => void; defaultCountry: string }) {
  const [adding, setAdding] = useState(list.length === 0); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const act = async (fn: () => Promise<Address[]>) => { setErr(''); try { onChange(await fn()); } catch (x) { setErr((x as Error).message); } };
  return (
    <div className="space-y-4">
      <h2 className="text-xl">Delivery addresses</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((a) => (
          <div key={a.id} className="card text-sm">
            <p className="font-semibold">{a.label}{a.isDefault && <span className="ml-2 rounded-full bg-teal-700 px-2 py-0.5 text-xs text-white">Default</span>}</p>
            <p className="mt-1 text-ink-700">{a.name}<br />{a.line1}{a.line2 ? <>, {a.line2}</> : null}<br />{a.city}{a.region ? `, ${a.region}` : ''} {a.postalCode}<br />{COUNTRIES.find((c) => c.code === a.country)?.name ?? a.country}{a.phone ? <><br />{a.phone}</> : null}</p>
            <div className="mt-3 flex gap-3">
              {!a.isDefault && <button className="text-teal-700 underline" onClick={() => act(() => post(`addresses/${a.id}/default`, {}))}>Make default</button>}
              <button className="text-danger underline" onClick={() => { if (confirm('Delete this address?')) void act(() => post(`addresses/${a.id}`, {}, 'DELETE')); }}>Delete</button>
            </div>
          </div>
        ))}
      </div>
      {!adding && list.length < 10 && <button className="btn-ghost" onClick={() => setAdding(true)}>Add an address</button>}
      {adding && (
        <form className="card max-w-xl space-y-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setErr('');
          const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          try { onChange(await post('addresses', { label: f.label || 'Home', name: f.name, line1: f.line1, line2: f.line2 || undefined, city: f.city, region: f.region || undefined,
            postalCode: f.postalCode, country: f.country, phone: f.phone || '', isDefault: f.isDefault === 'on' })); setAdding(false); }
          catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="a-label">Label</label><input id="a-label" name="label" defaultValue="Home" maxLength={40} className="input" /></div>
            <div><label className="label" htmlFor="a-name">Full name</label><input id="a-name" name="name" required maxLength={120} className="input" autoComplete="name" /></div>
          </div>
          <label className="label" htmlFor="a-line1">Address line 1</label><input id="a-line1" name="line1" required maxLength={200} className="input" autoComplete="address-line1" />
          <label className="label" htmlFor="a-line2">Address line 2 (optional)</label><input id="a-line2" name="line2" maxLength={200} className="input" autoComplete="address-line2" />
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor="a-city">City</label><input id="a-city" name="city" required maxLength={100} className="input" autoComplete="address-level2" /></div>
            <div><label className="label" htmlFor="a-region">State / region</label><input id="a-region" name="region" maxLength={100} className="input" autoComplete="address-level1" /></div>
            <div><label className="label" htmlFor="a-postal">Postal code</label><input id="a-postal" name="postalCode" required maxLength={20} className="input" autoComplete="postal-code" /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="a-country">Country</label>
              <select id="a-country" name="country" required defaultValue={COUNTRIES.some((c) => c.code === defaultCountry) ? defaultCountry : ''} className="input"><option value="">Choose…</option>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></div>
            <div><label className="label" htmlFor="a-phone">Phone for delivery (optional)</label><input id="a-phone" name="phone" type="tel" maxLength={20} className="input" autoComplete="tel" /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isDefault" defaultChecked={list.length === 0} /> Use as my default address</label>
          <div className="flex gap-3"><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button>{list.length > 0 && <button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>}</div>
        </form>
      )}
      <Msg err={err} />
      <p className="text-xs text-ink-500">Addresses are stored encrypted and used only to deliver your orders.</p>
    </div>
  );
}

function Alerts({ list, onChange }: { list: Alert[]; onChange: (a: Alert[]) => void }) {
  const [err, setErr] = useState('');
  const kind: Record<string, string> = { price_drop: 'Price drop', back_in_stock: 'Back in stock', new_offer: 'New offer' };
  return (
    <div className="space-y-4">
      <h2 className="text-xl">Price alerts</h2>
      {list.length === 0 && <p className="text-sm text-ink-600">No active alerts. Open any product and use &quot;Alert me&quot; to get an email when the price drops.</p>}
      <ul className="space-y-2">{list.map((a) => (
        <li key={a.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <span><Link href={`/p/${a.slug}`} className="font-medium hover:underline">{a.title}</Link> · {kind[a.kind] ?? a.kind}{a.target_price != null && a.currency_code ? ` below ${money(a.target_price, a.currency_code.trim())}` : ''} · since {date(a.created_at)}</span>
          <button className="text-danger underline" onClick={async () => { setErr(''); try { onChange(await post(`alerts/${a.id}`, {}, 'DELETE')); } catch (x) { setErr((x as Error).message); } }}>Stop alert</button>
        </li>
      ))}</ul>
      <Msg err={err} />
    </div>
  );
}

function RewardsView({ r }: { r: Rewards | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <h2 className="text-xl">Rewards</h2>
      <div className="card text-sm">
        <h3 className="text-base">Refer a friend</h3>
        {r?.referralLink ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded bg-ink-50 px-2 py-1">{r.referralLink}</code>
            <button className="btn-ghost" onClick={async () => { await navigator.clipboard.writeText(r.referralLink!); setCopied(true); }}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
        ) : <p className="mt-2 text-ink-600">You don&apos;t have a referral link yet. <Link href="/refer" className="text-teal-700 underline">Get your link</Link> using this account&apos;s email.</p>}
      </div>
      <div className="card text-sm">
        <h3 className="text-base">Vouchers</h3>
        {!r?.vouchers.length ? <p className="mt-2 text-ink-600">No vouchers yet. You earn one when a friend you referred completes an order.</p> : (
          <table className="mt-2 w-full text-left"><thead><tr className="text-ink-500"><th className="py-1">Code</th><th>Value</th><th>Status</th><th>Expires</th></tr></thead>
            <tbody>{r.vouchers.map((v) => <tr key={v.code} className="border-t border-ink-100"><td className="py-1 font-mono">{v.code}</td><td>{money(v.amount, v.currency_code)}</td><td className="capitalize">{v.status}</td><td>{date(v.expires_at)}</td></tr>)}</tbody></table>
        )}
      </div>
    </div>
  );
}

function Security({ onDeleted }: { onDeleted: () => void }) {
  const [ok, setOk] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [delErr, setDelErr] = useState('');
  return (
    <div className="space-y-6">
      <form className="card max-w-xl space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setOk(''); setErr('');
        const form = e.currentTarget; const f = new FormData(form);
        if (f.get('password') !== f.get('password2')) { setErr('The two new passwords do not match.'); return; }
        setBusy(true);
        try { await post('password/change', { current: f.get('current'), password: f.get('password') }); setOk('Password changed. Other devices were signed out.'); form.reset(); }
        catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
      }}>
        <h2 className="text-xl">Change password</h2>
        <label className="label" htmlFor="s-cur">Current password</label><input id="s-cur" name="current" type="password" required className="input" autoComplete="current-password" />
        <label className="label" htmlFor="s-new">New password</label><input id="s-new" name="password" type="password" required minLength={8} maxLength={200} className="input" autoComplete="new-password" />
        <label className="label" htmlFor="s-new2">Confirm new password</label><input id="s-new2" name="password2" type="password" required minLength={8} maxLength={200} className="input" autoComplete="new-password" />
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
        <Msg ok={ok} err={err} />
        <p className="text-xs text-ink-500">Every sign-in also needs a code sent to your email.</p>
      </form>
      <form className="card max-w-xl space-y-3 border-danger/30" onSubmit={async (e) => {
        e.preventDefault(); setDelErr('');
        if (!confirm('Delete your account? This cannot be undone.')) return;
        try { await post('delete', { password: new FormData(e.currentTarget).get('password') }); onDeleted(); } catch (x) { setDelErr((x as Error).message); }
      }}>
        <h2 className="text-xl">Delete account</h2>
        <p className="text-sm text-ink-600">Removes your login, profile and saved addresses. Records of past orders are kept as the law requires, but no longer linked to a login.</p>
        <label className="label" htmlFor="d-pw">Password</label><input id="d-pw" name="password" type="password" required className="input" autoComplete="current-password" />
        <button className="btn-ghost text-danger">Delete my account</button>
        <Msg err={delErr} />
      </form>
    </div>
  );
}
