'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';

/** One navigation row for the five divisions (replaces the separate division bar): Shop, Business, AI, Quotes (RFQ), Developers (API). */
export const NAV: { href: string; label: string; icon: IconName; match: string[]; badge?: string }[] = [
  { href: '/categories', label: 'Shop', icon: 'bag', match: ['/categories', '/search', '/p', '/compare', '/christmas', '/new-year', '/our-products'] },
  { href: '/business', label: 'Business', icon: 'building', match: ['/business'] },
  { href: '/assistant', label: 'AI assistant', icon: 'sparkle', match: ['/assistant', '/ai'] },
  { href: '/rfq', label: 'Get quotes', icon: 'quote', match: ['/rfq'] },
  { href: '/ai-tools', label: 'Free AI tools', icon: 'cpu', match: ['/ai-tools'] },
  { href: '/developers', label: 'Developers', icon: 'code', match: ['/developers'] },
];

const active = (path: string, match: string[]) => match.some((m) => path === m || path.startsWith(`${m}/`));

export function MainNav() {
  const path = usePathname() ?? '/';
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} aria-current={active(path, n.match) ? 'page' : undefined}
          className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active(path, n.match) ? 'bg-teal-50 text-teal-800' : 'text-ink-700 hover:bg-ink-50 hover:text-ink-900'}`}>
          {n.label}{n.badge ? <span className="ml-1.5 rounded bg-ink-100 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-ink-500">{n.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Phone and tablet menu: the same links plus the secondary ones, in a disclosure (works without JavaScript). */
export function MobileMenu({ extra }: { extra: { href: string; label: string }[] }) {
  return (
    <details className="group relative lg:hidden">
      <summary className="flex cursor-pointer list-none items-center rounded-lg p-2 text-ink-700 hover:bg-ink-50 [&::-webkit-details-marker]:hidden" aria-label="Menu">
        <Icon name="menu" size={22} className="group-open:hidden" /><Icon name="close" size={22} className="hidden group-open:block" />
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-line bg-white p-2 shadow-lift">
        <ul>
          {NAV.map((n) => (
            <li key={n.href}><Link href={n.href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-ink-50"><Icon name={n.icon} className="text-teal-700" />{n.label}{n.badge ? <span className="ml-auto text-[10px] uppercase text-ink-400">{n.badge}</span> : null}</Link></li>
          ))}
        </ul>
        <ul className="mt-1 border-t border-line pt-1">
          {extra.map((x) => <li key={x.href}><Link href={x.href} className="block rounded-lg px-3 py-2 text-sm text-ink-600 hover:bg-ink-50">{x.label}</Link></li>)}
        </ul>
      </div>
    </details>
  );
}
