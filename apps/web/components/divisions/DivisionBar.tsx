'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DIVISIONS } from '@gacp/core';

const ROUTES: Record<string, string[]> = { business: ['/business'], ai: ['/ai', '/assistant'], rfq: ['/rfq'], api: ['/developers'] };

/** Top strip on every page (owner 17 Dec 2026): the five BuySense divisions, current one highlighted. Shop is everything else. */
export function DivisionBar() {
  const path = usePathname() ?? '/';
  const current = Object.entries(ROUTES).find(([, ps]) => ps.some((p) => path === p || path.startsWith(`${p}/`)))?.[0] ?? (path.startsWith('/admin') ? '' : 'shop');
  return (
    <nav aria-label="BuySense divisions" className="bg-ink-900 text-xs text-ink-200">
      <ul className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto whitespace-nowrap px-4 py-1.5">
        {DIVISIONS.map((d) => (
          <li key={d.code}>
            <Link href={d.href} aria-current={current === d.code ? 'page' : undefined}
              className={`rounded-full px-3 py-1 font-medium ${current === d.code ? 'bg-white text-ink-900' : 'hover:text-white'}`}>
              {d.short}{d.status === 'in_development' ? <span className="ml-1 text-[10px] text-ink-400">soon</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
