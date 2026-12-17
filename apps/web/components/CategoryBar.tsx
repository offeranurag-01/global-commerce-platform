import Link from 'next/link';
import { categoryCounts } from '@/lib/category-counts';

/** One quiet line of category links (only categories that have products), plus an "All categories" menu. */
export async function CategoryBar() {
  const all = await categoryCounts();
  const stocked = all.some((c) => c.total > 0) ? all.filter((c) => c.total > 0) : all; // API down: show every category rather than none
  return (
    <div className="border-t border-line bg-white">
      <div className="container-page flex items-center gap-2 py-1 text-[13px]">
        <details className="relative shrink-0">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1 font-semibold text-ink-800 hover:bg-ink-50 [&::-webkit-details-marker]:hidden">
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>All categories
          </summary>
          <ul className="absolute left-0 z-40 mt-1 max-h-[70vh] w-64 overflow-auto rounded-xl border border-line bg-white py-1 shadow-lift">
            {stocked.map((c) => (
              <li key={c.slug}><Link href={`/categories/${c.slug}`} className="flex justify-between px-3 py-1.5 hover:bg-ink-50"><span>{c.name}</span><span className="tabular text-ink-400">{c.total}</span></Link></li>
            ))}
            <li className="border-t border-line"><Link href="/categories" className="block px-3 py-1.5 text-teal-700">See every category</Link></li>
          </ul>
        </details>
        <nav aria-label="Categories" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto whitespace-nowrap text-ink-600 [scrollbar-width:none]">
          {stocked.map((c) => <Link key={c.slug} href={`/categories/${c.slug}`} className="rounded-md px-2 py-1 hover:bg-ink-50 hover:text-ink-900">{c.name}</Link>)}
        </nav>
      </div>
    </div>
  );
}
