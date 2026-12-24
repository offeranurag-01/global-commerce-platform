import { liveOwnProducts, amazonInLink, type OwnProduct, STUDIO_PRODUCTS, STUDIO_SHOP, studioPrice, studioOrderText, studioPhoto, BULK_POWDERS, POWDER_MIN_KG, bulkOrderText, POWDER_JARS, powderPriceText, powderOrderText } from '@/lib/own-products';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { BRAND } from '@/lib/api';
import { BUSINESS } from '@/lib/business';
import { breadcrumbLd, ldJson } from '@/lib/seo';

export const metadata = {
  title: `Bonsai, terrariums and powders from ${BRAND} (India)`,
  description: `Jade and ficus bonsai, succulents and terrariums from ${BRAND}'s own range, on Amazon.in (India) and from our ${STUDIO_SHOP.name} studio, shipped across India and abroad. Fruit, vegetable and spice powders in bulk and in jars, India only.`,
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
        <p className="text-sm font-medium text-teal-700">Ships across India and abroad · Order on WhatsApp</p>
        <h2 id="studio" className="mt-1 text-2xl">Handmade at {STUDIO_SHOP.name}, {STUDIO_SHOP.city}</h2>
        <p className="mt-2 max-w-2xl text-ink-600">Bonsai, terrariums and succulents from our own studio. We ship anywhere in India and abroad, for example to Nepal. Delivery abroad depends on the destination country's rules for importing live plants, so we confirm whether we can send it, the delivery cost and the timing on WhatsApp before you pay. Prices are in Indian rupees and do not include delivery.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STUDIO_PRODUCTS.map((p) => (
            <li key={p.id} id={p.id} className="card scroll-mt-40 flex flex-col items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={studioPhoto(p.photo)} alt={p.name} width={600} height={600} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
              <h3 className="text-base">{p.name}</h3>
              <p className="text-sm text-ink-600">₹{studioPrice(p.priceInr).toLocaleString('en-IN')} plus delivery</p>
              <WhatsAppButton text={studioOrderText(p)} label="Order on WhatsApp" className="mt-auto" creditAffiliate />
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-12" aria-labelledby="powders">
        <p className="text-sm font-medium text-teal-700">India only · Order on WhatsApp</p>
        <h2 id="powders" className="mt-1 scroll-mt-40 text-2xl">Fruit, vegetable and spice powders</h2>
        <h3 className="mt-4 text-lg">In bulk, from {POWDER_MIN_KG} kg</h3>
        <p className="mt-1 max-w-2xl text-ink-600">Prices are per kg in Indian rupees. Delivery and GST are extra. The smallest order is {POWDER_MIN_KG} kg in total, and you can mix powders. Prices can change, so we confirm the price, stock, tax and delivery cost before you pay.</p>
        <ul className="mt-4 grid gap-x-8 lg:grid-cols-2">
          {BULK_POWDERS.map((p) => (
            <li key={p.id} id={p.id} className="scroll-mt-40 flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
              <span><span className="block font-semibold text-ink-900">{p.name}</span><span className="text-sm text-ink-600">₹{p.pricePerKg.toLocaleString('en-IN')} per kg</span></span>
              <WhatsAppButton text={bulkOrderText(p)} label="Order on WhatsApp" creditAffiliate />
            </li>
          ))}
        </ul>
        <h3 className="mt-8 text-lg">In jars</h3>
        <p className="mt-1 max-w-2xl text-ink-600">Prices are per jar in Indian rupees. Delivery and GST are extra. We confirm the price, stock, tax and delivery cost before you pay. You can ask us for the full label before you order.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {POWDER_JARS.map((p) => (
            <li key={p.id} id={p.id} className="card scroll-mt-40 flex flex-col items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.photo} alt={`Jar of ${p.name}`} width={400} height={400} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
              <h4 className="text-base">{p.name}</h4>
              <p className="text-sm text-ink-600">{p.grams} g jar · {powderPriceText(p)}</p>
              <WhatsAppButton text={powderOrderText(p)} label="Order on WhatsApp" className="mt-auto" creditAffiliate />
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-8 text-xs text-ink-500">The Amazon.in products are sold by {BUSINESS.legalName}, the company that runs {BRAND}. Amazon.in links include our Amazon Associates tag, so {BRAND} may earn a fee from Amazon at no extra cost to you. Amazon.in delivers to addresses in India only.</p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Our products', path: '/our-products' }])) }} />
    </div>
  );
}
