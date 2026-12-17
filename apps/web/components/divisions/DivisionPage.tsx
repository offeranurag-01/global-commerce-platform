import Link from 'next/link';
import { DIVISIONS, divisionByCode, type DivisionCode } from '@gacp/core';
import { StatusBadge } from './StatusBadge';
import { EarlyAccessForm } from './EarlyAccessForm';

/** Shared layout for the division landing pages: what it is, what works today, what is coming, and how we earn money. */
export function DivisionPage({ code, children }: { code: DivisionCode; children?: React.ReactNode }) {
  const d = divisionByCode(code)!;
  const upcoming = d.features.filter((f) => f.status === 'early_access' || f.status === 'in_development');
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <p className="flex items-center gap-2 text-sm font-medium text-teal-700">{d.name} <StatusBadge status={d.status} /></p>
      <h1 className="mt-1 text-3xl">{d.tagline}</h1>
      <p className="mt-2 text-ink-600">For: {d.audience}.</p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {d.features.map((f) => {
          const usable = f.href && (f.status === 'live' || f.status === 'beta');
          return (
            <li key={f.key} className="card flex flex-col">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{f.name}<StatusBadge status={f.status} /></p>
              <p className="mt-1 flex-1 text-sm text-ink-600">{f.text}</p>
              {usable ? <Link href={f.href!} className="mt-3 text-sm font-medium text-teal-700">Use it now →</Link>
                : f.status === 'early_access' ? <a href="#early-access" className="mt-3 text-sm font-medium text-teal-700">Join early access →</a>
                : f.status === 'live' ? null : <p className="mt-3 text-xs text-ink-500">Being built. Not available yet.</p>}
            </li>
          );
        })}
      </ul>
      {children && <div className="mt-10">{children}</div>}
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {upcoming.length > 0 || d.status === 'in_development'
          ? <EarlyAccessForm division={d.code} features={upcoming.map(({ key, name }) => ({ key, name }))} title={d.status === 'in_development' ? `Join the ${d.name} waitlist` : `Early access to ${d.name}`} />
          : null}
        <div className="card bg-ink-50 text-sm text-ink-700">
          <h2 className="text-lg">How {d.name} makes money</h2>
          <p className="mt-2">{d.revenue}</p>
          <p className="mt-2">Our AI agents search, compare and prepare. They never pay, accept a supplier’s terms or place an order on your behalf: you decide every purchase.</p>
          <p className="mt-2"><Link href="/legal/editorial-methodology" className="underline">How we rank</Link> · <Link href="/legal/affiliate-disclosure" className="underline">How we make money</Link></p>
        </div>
      </div>
      <nav aria-label="Other divisions" className="mt-10">
        <h2 className="text-lg">Other BuySense divisions</h2>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {DIVISIONS.filter((x) => x.code !== code).map((x) => <li key={x.code}><Link href={x.href} className="card block px-4 py-2 hover:border-teal-500">{x.name}</Link></li>)}
        </ul>
      </nav>
    </div>
  );
}

/** Homepage strip: five ways to buy with BuySense, each with its honest status. */
export function DivisionStrip() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6" aria-labelledby="divisions">
      <h2 id="divisions" className="text-2xl">Five ways to buy with BuySense</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {DIVISIONS.map((d) => (
          <li key={d.code}>
            <Link href={d.code === 'shop' ? '/categories' : d.href} className="card block h-full hover:border-teal-500">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{d.name}<StatusBadge status={d.status} /></p>
              <p className="mt-1 text-sm text-ink-600">{d.tagline}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
