import Link from 'next/link';
import { liveOwnProducts, amazonInLink } from '@/lib/own-products';

/** Our own bonsai and terrariums on Amazon.in (owner request 15 Dec 2026). India delivery only; no price shown until we have real ones. */
export function OwnProductsStrip({ title, note }: { title: string; note?: string }) {
  return (
    <section className="mt-12">
      <div className="flex items-end justify-between gap-4">
        <div><h2 className="text-2xl">{title}</h2><p className="mt-1 text-sm text-ink-600">{note ?? 'From our own range, sold on Amazon.in. Delivery within India only; price and delivery date shown on Amazon.in.'}</p></div>
        <Link href="/our-products" className="shrink-0 text-sm text-teal-700">See all</Link>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        {liveOwnProducts().map((p) => <li key={p.asin}><a href={amazonInLink(p.asin)} rel="sponsored nofollow noopener" target="_blank" className="card block px-4 py-2 hover:border-teal-500">{p.name} · Amazon.in</a></li>)}
      </ul>
    </section>
  );
}
