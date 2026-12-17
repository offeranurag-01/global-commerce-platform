import Link from 'next/link';

/** Previous / next links for lists of 24 (the catalogue API's page size). Renders nothing when everything fits on one page. */
export function Pager({ total, page, href, perPage = 24 }: { total: number; page: number; href: (page: number) => string; perPage?: number }) {
  const pages = Math.min(500, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  const btn = 'rounded-lg border border-ink-200 px-4 py-2 text-sm font-semibold hover:border-teal-500';
  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-600">Showing {from}–{to} of {total} · page {page} of {pages}</p>
      <div className="flex gap-2">
        {page > 1 ? <Link className={btn} href={href(page - 1)} rel="prev">← Previous</Link> : <span className={`${btn} opacity-40`} aria-disabled="true">← Previous</span>}
        {page < pages ? <Link className={btn} href={href(page + 1)} rel="next">Next →</Link> : <span className={`${btn} opacity-40`} aria-disabled="true">Next →</span>}
      </div>
    </nav>
  );
}

/** URL-safe slug, same rule as the category seed (packages/db seed.ts slugify). */
export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
