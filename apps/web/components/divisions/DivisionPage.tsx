import Link from 'next/link';
import { DIVISIONS, divisionByCode, type DivisionCode } from '@gacp/core';
import { StatusBadge } from './StatusBadge';
import { EarlyAccessForm } from './EarlyAccessForm';
import { Icon, type IconName } from '@/components/ui/Icon';
import { WhatsAppButton } from '@/components/WhatsAppButton';

type Cta = { href: string; label: string; primary?: boolean };
/** Each division gets its own entry points and a short "how it works" (B2B pages are visibly different from the shop). */
const HERO: Record<DivisionCode, { icon: IconName; ctas: Cta[]; steps?: [string, string][] }> = {
  shop: { icon: 'bag', ctas: [{ href: '/categories', label: 'Browse categories', primary: true }, { href: '/assistant', label: 'Ask the AI assistant' }] },
  business: { icon: 'building', ctas: [{ href: '/business/assistant', label: 'Free purchasing assistant', primary: true }, { href: '/rfq/analyse#check', label: 'Are you overpaying? Check a quote' }, { href: '/rfq/new', label: 'Request quotes' }, { href: '/supplier', label: 'Become a supplier' }, { href: '/ai/budget', label: 'Plan a budget' }],
    steps: [['Post what you need', 'Product, quantity, deadline and the most you would pay per unit.'], ['We search and invite', 'Agents check approved stores every hour; our team may invite suppliers to quote.'], ['Compare and decide', 'Quotes side by side on total cost, delivery and terms. You place the order.']] },
  ai: { icon: 'sparkle', ctas: [{ href: '/assistant', label: 'Ask the assistant', primary: true }, { href: '/ai/budget', label: 'Plan a budget' }, { href: '/assistant#find-it', label: 'Find it for me' }] },
  rfq: { icon: 'quote', ctas: [{ href: '/rfq/new', label: 'Post a request', primary: true }, { href: '/rfq/analyse#check', label: 'Are you overpaying? Check a quote' }, { href: '/rfq/analyse', label: 'Compare quotes you have' }, { href: '/supplier', label: 'Become a supplier' }],
    steps: [['Post once', 'Free for buyers. Confirm by email and the request goes live for 30 days.'], ['Receive quotations', 'Matching catalogue offers are emailed as they appear; approved suppliers can quote.'], ['Compare on total cost', 'Unit price, shipping, tax, delivery and warranty in one table, arithmetic shown.']] },
  api: { icon: 'code', ctas: [{ href: '/developers/keys', label: 'Get a free API key', primary: true }, { href: '/developers/docs', label: 'Read the docs' }] },
};

/** Division landing page: navy hero with clear entry points, then what works today (Live/Beta) and what is coming, kept apart. */
export function DivisionPage({ code, children }: { code: DivisionCode; children?: React.ReactNode }) {
  const d = divisionByCode(code)!;
  const h = HERO[code];
  const now = d.features.filter((f) => f.status === 'live' || f.status === 'beta');
  const upcoming = d.features.filter((f) => f.status === 'early_access' || f.status === 'in_development');
  return (
    <>
      <section className="relative overflow-hidden bg-ink-900 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,transparent_55%,rgba(18,179,163,.18))]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:40px_40px]" />
        <div className="container-page relative py-14 md:py-20">
          <p className="flex flex-wrap items-center gap-3 text-sm font-semibold text-teal-300"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500/15 text-teal-300 ring-1 ring-teal-400/30"><Icon name={h.icon} /></span>{d.name}<StatusBadge status={d.status} dark /></p>
          <h1 className="mt-5 max-w-3xl text-3xl leading-tight text-white md:text-[44px]">{d.tagline}</h1>
          <p className="mt-3 text-ink-200">Built for {d.audience.toLowerCase()}.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {h.ctas.map((c) => c.primary
              ? <Link key={c.href} href={c.href} className="btn-primary btn-lg bg-teal-500 text-ink-950 hover:bg-teal-400">{c.label}<Icon name="arrow" size={18} /></Link>
              : <Link key={c.href} href={c.href} className="btn-on-dark btn-lg">{c.label}</Link>)}
            {(code === 'business' || code === 'rfq') && <WhatsAppButton kind="buy" className="btn-lg" />}
          </div>
        </div>
      </section>

      {h.steps && (
        <section className="border-b border-line bg-white">
          <ol className="container-page grid gap-6 py-10 md:grid-cols-3">
            {h.steps.map(([t, x], i) => (
              <li key={t} className="flex gap-4"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-900 font-display text-sm font-bold text-white">{i + 1}</span><span><strong className="block font-display text-ink-900">{t}</strong><span className="text-sm text-ink-600">{x}</span></span></li>
            ))}
          </ol>
        </section>
      )}

      <div className="container-page section">
        {now.length > 0 && (<>
          <p className="eyebrow">Available now</p>
          <h2 className="section-title mt-1">What you can use today</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {now.map((f) => (
              <li key={f.key} className="card flex flex-col">
                <div className="flex items-start justify-between gap-2"><p className="font-display font-bold text-ink-900">{f.name}</p><StatusBadge status={f.status} /></div>
                <p className="mt-2 flex-1 text-sm text-ink-600">{f.text}</p>
                {f.href ? <Link href={f.href} className="btn-ghost mt-4 self-start">Use it now<Icon name="arrow" size={16} /></Link> : <p className="mt-4 text-xs text-ink-500">Built into every product page.</p>}
              </li>
            ))}
          </ul>
        </>)}

        {children && <div className="mt-12">{children}</div>}

        {upcoming.length > 0 && (
          <div className="mt-14">
            <p className="eyebrow text-ink-500">Coming next</p>
            <h2 className="section-title mt-1">In early access or being built</h2>
            <p className="section-lead text-sm">These are not available yet. Early access means a sign-up list only: nothing is charged and no date is promised.</p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((f) => (
                <li key={f.key} className="rounded-xl border border-dashed border-ink-200 bg-mist/60 p-5">
                  <div className="flex items-start justify-between gap-2"><p className="font-display font-bold text-ink-700">{f.name}</p><StatusBadge status={f.status} /></div>
                  <p className="mt-2 text-sm text-ink-600">{f.text}</p>
                  {f.status === 'early_access' ? <a href="#early-access" className="link mt-3 inline-block text-sm">Join early access</a> : <p className="mt-3 text-xs text-ink-500">Being built. Not available yet.</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {upcoming.length > 0 || d.status === 'in_development'
            ? <EarlyAccessForm division={d.code} features={upcoming.map(({ key, name }) => ({ key, name }))} title={d.status === 'in_development' ? `Join the ${d.name} waitlist` : `Early access to ${d.name}`} />
            : null}
          <div className="panel text-sm text-ink-700">
            <h2 className="text-lg">How {d.name} makes money</h2>
            <p className="mt-2">{d.revenue}</p>
            <p className="mt-2">Our AI agents search, compare and prepare. They never pay, accept a supplier’s terms or place an order on your behalf: you decide every purchase.</p>
            <p className="mt-3"><Link href="/legal/editorial-methodology" className="link">How we rank</Link> · <Link href="/legal/affiliate-disclosure" className="link">How we make money</Link></p>
          </div>
        </div>

        <nav aria-label="Other divisions" className="mt-14">
          <h2 className="text-lg">Other {d.name.split(' ')[0]} divisions</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {DIVISIONS.filter((x) => x.code !== code).map((x) => <li key={x.code}><Link href={x.code === 'shop' ? '/categories' : x.href} className="chip">{x.name}<StatusBadge status={x.status} /></Link></li>)}
          </ul>
        </nav>
      </div>
    </>
  );
}
