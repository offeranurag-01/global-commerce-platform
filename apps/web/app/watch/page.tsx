import Link from 'next/link';
import { market } from '@/lib/api';
import { PriceWatchForm } from '@/components/PriceWatchForm';
import { PageHero } from '@/components/ui/PageHero';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'BuySense Price Watch: get emailed when the right offer appears',
  description: 'Tell BuySense the product, your maximum price, preferred brand and delivery country. We check partner stores every hour and email you when a matching offer appears.',
  alternates: { canonical: '/watch' },
};
const CUR: Record<string, string> = { US: 'USD', IN: 'INR', GB: 'GBP', CA: 'CAD', AU: 'AUD', SG: 'SGD', AE: 'AED', DE: 'EUR', FR: 'EUR', NZ: 'NZD' };

export default async function WatchPage({ searchParams }: { searchParams: Promise<{ q?: string; max?: string }> }) {
  const sp = await searchParams; const country = await market();
  const max = Number(sp.max); const q = (sp.q ?? '').slice(0, 300);
  return (
    <>
      <PageHero parent={{ href: '/ai', label: 'BuySense AI' }} status="live" title="BuySense Price Watch"
        lead="Say what you want, the most you will pay, the brand you prefer and where it should be delivered. Our agents check the offers of authorised partner stores and suppliers every hour and email you when one matches." />
      <div className="container-page grid max-w-5xl gap-10 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <PriceWatchForm initialRequest={q} initialBudget={Number.isFinite(max) && max > 0 ? max : null} initialCurrency={CUR[country] ?? 'USD'} initialCountry={country} />
        <div className="space-y-5 text-sm text-ink-700">
          <section><h2 className="text-lg">How it works</h2>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5">
              <li>Confirm the watch from the email we send (nothing starts before you do).</li>
              <li>Every hour we check live offers from authorised partner stores and verified suppliers against your product, price, brand and country.</li>
              <li>When something new matches, you get one email (at most one a day) with each product’s lowest price and a link to compare every store.</li>
              <li>The watch ends after the time you chose. Stop it any time with the link in every email.</li>
            </ol></section>
          <section><h2 className="text-lg">What we promise</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Only real offers we have checked. No invented prices or deals.</li>
              <li>We never buy for you and never ask for payment details.</li>
              <li>Commission never decides what we send you.</li>
            </ul></section>
          <p>Watching one product you already found? Use the <strong>price-drop alert</strong> on its product page. Buying for a business? <Link className="link" href="/rfq/new">Request supplier quotations</Link>.</p>
        </div>
      </div>
    </>
  );
}
