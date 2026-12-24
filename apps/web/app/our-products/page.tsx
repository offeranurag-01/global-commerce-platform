import { liveOwnProducts, amazonInLink, type OwnProduct, STUDIO_PRODUCTS, STUDIO_SHOP, studioLink } from '@/lib/own-products';
import { BRAND } from '@/lib/api';
import { BUSINESS } from '@/lib/business';
import { breadcrumbLd, ldJson } from '@/lib/seo';

export const metadata = {
  title: `Bonsai and terrariums by ${BRAND} (India)`,
  description: `Jade and ficus bonsai, succulents and terrariums from ${BRAND}'s own range, sold on Amazon.in and in our ${STUDIO_SHOP.name} shop, India only.`,
  alternates: { canonical: '/our-products' },
};

function Icon({ kind }: { kind: OwnProduct['kind'] | 'succulent' }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-16 w-16 text-teal-700">
      {kind !== 'terrarium' ? (<>
        <ellipse cx="32" cy="22" rx="20" ry="11" fill="currentColor" opacity=".25" />
        <path d="M32 44V28m0 6-8-6m8 2 7-5" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M16 44h32l-4 10H20z" fill="currentColor" opacity=".6" />
      </>) : (<>
        <path d="M18 20h28v28a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8z" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M20 46c6-6 10-2 14-8 3 5 6 3 10 8" fill="currentColor" opacity=".35" />
        <path d="M32 38v-8m0 3 4-4" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </>)}
    </svg>
  );
}

export default function OurProducts() {
  const items = liveOwnProducts();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="text-sm font-medium text-teal-700">India only · Sold on Amazon.in</p>
      <h1 className="mt-1 text-3xl">Bonsai and terrariums from {BRAND}</h1>
      <p className="mt-2 max-w-2xl text-ink-600">Our own range of living plants, sold and shipped through Amazon.in, delivery within India only. Prices, photos and delivery dates are on each Amazon.in page.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((p) => (
          <li key={p.asin} className="card flex flex-col items-start gap-3">
            <Icon kind={p.kind} />
            <h2 className="text-base">{p.name}</h2>
            <p className="text-sm text-ink-600">See the price and delivery date on Amazon.in.</p>
            <a href={amazonInLink(p.asin)} rel="sponsored nofollow noopener" target="_blank" className="btn-primary mt-auto">View on Amazon.in</a>
          </li>
        ))}
      </ul>
      <section className="mt-12" aria-labelledby="studio">
        <p className="text-sm font-medium text-teal-700">India only · Sold in our studio shop</p>
        <h2 id="studio" className="mt-1 text-2xl">More from {STUDIO_SHOP.name}, {STUDIO_SHOP.city}</h2>
        <p className="mt-2 max-w-2xl text-ink-600">Handmade bonsai, terrariums and succulents from our own studio shop. Prices below are as the shop showed them on {STUDIO_SHOP.pricesCheckedOn}; the shop page has the current price and how to order.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STUDIO_PRODUCTS.map((p) => (
            <li key={p.id} className="card flex flex-col items-start gap-3">
              <Icon kind={p.kind} />
              <h3 className="text-base">{p.name}</h3>
              <p className="text-sm text-ink-600">₹{p.priceInr.toLocaleString('en-IN')} on {STUDIO_SHOP.pricesCheckedOn}</p>
              <a href={studioLink(p.id)} rel="noopener" target="_blank" className="btn-primary mt-auto">View in our shop</a>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-8 text-xs text-ink-500">The Amazon.in products are sold by {BUSINESS.legalName}, the company that runs {BRAND}. Amazon.in links include our Amazon Associates tag, so {BRAND} may earn a fee from Amazon at no extra cost to you. Amazon.in delivers to addresses in India only.</p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Our products', path: '/our-products' }])) }} />
    </div>
  );
}
