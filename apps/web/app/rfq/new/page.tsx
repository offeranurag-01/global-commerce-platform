import Link from 'next/link';
import { RfqForm } from '@/components/divisions/RfqForm';
import { PageHero } from '@/components/ui/PageHero';
import { Icon } from '@/components/ui/Icon';
import { MatestBand } from '@/components/partners/MatestBand';

export const metadata = { title: 'Post a request for quotation (RFQ)', description: 'Tell BuySense what your business needs, how many and by when. Our agents look for it and suppliers can quote. Free for buyers.', alternates: { canonical: '/rfq/new' } };

export default function NewRfq() {
  return (
    <>
      <PageHero parent={{ href: '/rfq', label: 'BuySense RFQ' }} status="beta" title="Request quotations" lead="Four fields and you are done. Agents check approved stores every hour and email real matches at or under your price per unit; our team may also invite suppliers to quote." />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_340px]">
        <RfqForm />
        <aside className="space-y-4">
          <div className="panel">
            <h2 className="text-base">Are you overpaying?</h2>
            <p className="mt-1 text-sm text-ink-600">Paste or upload one quote or invoice. We show any cheaper offer we really have, and you can ask suppliers to beat your price in one click.</p>
            <Link href="/rfq/analyse#check" className="btn-primary mt-3">Check a quote<Icon name="arrow" size={16} /></Link>
            <Link href="/rfq/analyse" className="mt-2 block text-sm underline">Or compare 2 to 5 quotes</Link>
          </div>
          <div className="panel">
            <h2 className="text-base">Are you a supplier?</h2>
            <p className="mt-1 text-sm text-ink-600">Apply to sell to BuySense buyers. Suppliers are reviewed before they can quote.</p>
            <Link href="/supplier" className="btn-ghost mt-3">Become a supplier<Icon name="arrow" size={16} /></Link>
          </div>
          <MatestBand compact />
          <ul className="space-y-2 px-1 text-sm text-ink-600">
            <li className="flex gap-2"><Icon name="shield" size={18} className="text-teal-700" />We never buy, pay or accept a quote for you.</li>
            <li className="flex gap-2"><Icon name="bell" size={18} className="text-teal-700" />At most one email a day, for 30 days. Stop any time.</li>
          </ul>
        </aside>
      </div>
    </>
  );
}
