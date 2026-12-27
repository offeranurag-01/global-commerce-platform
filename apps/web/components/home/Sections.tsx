import Link from 'next/link';
import { DIVISIONS } from '@gacp/core';
import { Icon, type IconName, CATEGORY_ICON } from '@/components/ui/Icon';
import { StatusBadge } from '@/components/divisions/StatusBadge';
import { WhatsAppButton } from '@/components/WhatsAppButton';

export function SectionHead({ eyebrow, title, lead, href, linkText = 'See all' }: { eyebrow?: string; title: string; lead?: React.ReactNode; href?: string; linkText?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 className="section-title mt-1">{title}</h2>{lead && <p className="section-lead text-sm">{lead}</p>}</div>
      {href && <Link href={href} className="link flex items-center gap-1 text-sm">{linkText}<Icon name="arrow" size={16} /></Link>}
    </div>
  );
}

/** The six doors into BuySense, right under the search (owner's concept). Every one leads to a page that works today. */
const ENTRIES: { href: string; title: string; text: string; icon: IconName }[] = [
  { href: '/categories', title: 'Shop', text: 'Compare products', icon: 'bag' },
  { href: '/business', title: 'Business', text: 'Buy in bulk', icon: 'building' },
  { href: '/assistant', title: 'Ask AI', text: 'Find anything', icon: 'sparkle' },
  { href: '/rfq/new', title: 'Get quotes', text: 'Compare suppliers', icon: 'quote' },
  { href: '/supplier', title: 'For sellers', text: 'Become a supplier', icon: 'store' },
  { href: '/developers', title: 'Developers', text: 'API access', icon: 'code' },
];
export function EntryTiles() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {ENTRIES.map((e) => (
        <li key={e.href}>
          <Link href={e.href} className="card-link flex h-full flex-col items-center px-3 py-5 text-center">
            <span className="icon-tile h-11 w-11"><Icon name={e.icon} size={22} /></span>
            <span className="mt-3 font-display text-[15px] font-bold text-ink-900">{e.title}</span>
            <span className="text-xs text-ink-500">{e.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const DIVISION_ICON: Record<string, IconName> = { shop: 'bag', business: 'building', ai: 'sparkle', rfq: 'quote', api: 'code' };
/** The five BuySense divisions with their honest status (Live, Beta, In development). Shown above the product listings. */
export function DivisionsGrid() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {DIVISIONS.map((d) => (
        <li key={d.code}>
          <Link href={d.code === 'shop' ? '/categories' : d.href} className="card-link flex h-full flex-col">
            <div className="flex items-center justify-between gap-2"><span className="icon-tile"><Icon name={DIVISION_ICON[d.code] ?? 'bag'} /></span><StatusBadge status={d.status} /></div>
            <p className="mt-3 font-display font-bold text-ink-900">{d.name}</p>
            <p className="mt-1 flex-1 text-sm text-ink-600">{d.tagline}</p>
            <p className="mt-3 flex items-center gap-1 text-sm font-medium text-teal-700">{d.status === 'in_development' ? 'Join the waitlist' : 'Open'}<Icon name="arrow" size={16} /></p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Visual category cards: the photo is a real product currently listed in that category (none is shown when there isn't one). */
export function CategoryCards({ items }: { items: { slug: string; name: string; count: number; image: string | null }[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
      {items.map((c) => (
        <li key={c.slug}>
          <Link href={`/categories/${c.slug}`} className="group block overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-mist">
              {c.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain p-4 mix-blend-multiply transition duration-300 group-hover:scale-105" />
                : <Icon name={CATEGORY_ICON[c.slug] ?? 'bag'} size={44} className="text-ink-300" />}
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="font-display text-[15px] font-bold text-ink-900">{c.name}</span>
              <span className="text-xs text-ink-500 tabular">{c.count} items</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function BusinessBand() {
  return (
    <div className="overflow-hidden rounded-2xl bg-ink-900 text-white">
      <div className="grid items-center gap-8 p-8 md:grid-cols-[1.4fr_1fr] md:p-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.12em] text-teal-400">BuySense Business</p>
          <h2 className="mt-2 text-2xl text-white md:text-3xl">Buying for your business?</h2>
          <p className="mt-2 max-w-xl text-ink-200">Post what you need once, get supplier quotations and compare them on total cost, delivery and terms. Posting a request is free; you decide every purchase.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/business/assistant" className="btn-primary btn-lg bg-teal-500 text-ink-950 hover:bg-teal-400">Free purchasing assistant</Link>
            <Link href="/rfq/new" className="btn-on-dark btn-lg">Request quotations</Link>
            <Link href="/supplier" className="btn-on-dark btn-lg">Become a supplier</Link>
            <WhatsAppButton kind="buy" className="btn-lg" />
          </div>
        </div>
        <ul className="grid gap-3 text-sm">
          {[['quote', 'One request, many suppliers', 'Describe the product, quantity, deadline and budget.'], ['compare', 'Quotes compared side by side', 'Price, delivery and terms, with the arithmetic shown.'], ['shield', 'You stay in control', 'AI never accepts a quote or pays on your behalf.']].map(([i, t, x]) => (
            <li key={t} className="flex gap-3 rounded-xl bg-white/5 p-4 ring-1 ring-white/10"><Icon name={i as IconName} className="mt-0.5 text-teal-400" /><span><strong className="block text-white">{t}</strong><span className="text-ink-300">{x}</span></span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Plain-language trust points shown under the hero: each one is a rule the site already follows. */
export function TrustRow() {
  const items: [IconName, string][] = [['clock', 'Prices checked and time-stamped'], ['shield', 'Rankings never use commission'], ['checkCircle', 'Only approved stores and suppliers'], ['lock', 'Secure PayPal checkout']];
  return (
    <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13px] text-ink-300">
      {items.map(([i, t]) => <li key={t} className="flex items-center gap-1.5"><Icon name={i} size={16} className="text-teal-400" />{t}</li>)}
    </ul>
  );
}
