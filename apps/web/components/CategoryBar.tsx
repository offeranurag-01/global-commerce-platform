import Link from 'next/link';
import { categoryCounts } from '@/lib/category-counts';

/** One line of category links (only categories that have products), plus an "All categories" dropdown. */
export async function CategoryBar() {
  const all = await categoryCounts();
  const stocked = all.some((c) => c.total > 0) ? all.filter((c) => c.total > 0) : all; // API down: show every category rather than none
  return (
    <div className="border-t border-ink-100 bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-1.5 text-sm">
        <details className="relative shrink-0">
          <summary className="cursor-pointer list-none rounded-md bg-ink-900 px-3 py-1 font-medium text-white marker:hidden">☰ All categories</summary>
          <ul className="absolute left-0 z-30 mt-1 max-h-[70vh] w-64 overflow-auto rounded-lg border border-ink-100 bg-white py-1 shadow-lg">
            {stocked.map((c) => (
              <li key={c.slug}><Link href={`/categories/${c.slug}`} className="flex justify-between px-3 py-1.5 hover:bg-ink-50"><span>{c.name}</span><span className="text-ink-400 tabular">{c.total}</span></Link></li>
            ))}
            <li className="border-t border-ink-100"><Link href="/categories" className="block px-3 py-1.5 text-teal-700">See every category</Link></li>
          </ul>
        </details>
        <nav aria-label="Categories" className="flex min-w-0 flex-1 gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
          {stocked.map((c) => <Link key={c.slug} href={`/categories/${c.slug}`} className="rounded-md px-2.5 py-1 hover:bg-ink-50 hover:text-teal-700">{c.name}</Link>)}
        </nav>
      </div>
    </div>
  );
}
