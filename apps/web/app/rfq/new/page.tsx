import { AiPhoneLine } from '@/components/AiPhoneLine';
import Link from 'next/link';
import { RfqForm } from '@/components/divisions/RfqForm';
import { PageHero } from '@/components/ui/PageHero';
import { Icon } from '@/components/ui/Icon';
import { MatestBand } from '@/components/partners/MatestBand';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { EngagedView } from '@/components/EngagedView';

export const metadata = { title: 'Post a request for quotation (RFQ)', description: 'Tell BuySense what your business needs, how many and by when. We start searching suppliers worldwide right away and email you what we have found within 24-48 hours. Free for buyers.', alternates: { canonical: '/rfq/new' } };

export default function NewRfq() {
  return (
    <>
      <PageHero parent={{ href: '/rfq', label: 'BuySense RFQ' }} status="beta" title="Tell us what your business needs" lead="Post your requirement free. Once you confirm your email, we start searching suppliers worldwide right away and email you what we have found within 24-48 hours: a search update, not a quote or an offer. If suppliers quote, the quotes reach you through BuySense, and you decide." />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {/* On a phone the side column comes after the whole form, so the short way is offered here first. */}
          <p className="text-sm text-ink-600 lg:hidden">Rather write one message? <Link href="/business/assistant" className="link">Our free assistant fills in this form for you</Link>.</p>
          <RfqForm />
        </div>
        <EngagedView step="rfq_page_engaged" />
        <aside className="space-y-4">
          <div className="panel">
            <h2 className="text-base">Rather say it in your own words?</h2>
            <p className="mt-1 text-sm text-ink-600">Our free assistant turns one message into this form and asks only for what is missing.</p>
            <Link href="/business/assistant" className="btn-ghost mt-3">Free purchasing assistant<Icon name="arrow" size={16} /></Link>
          </div>
          <div className="panel">
            <h2 className="text-base">Prefer WhatsApp?</h2>
            <p className="mt-1 text-sm text-ink-600">Tell us the product, quantity and delivery country in a chat instead.</p>
            <WhatsAppButton kind="buy" className="mt-3 w-full" />
            <p className="mt-3 text-sm"><AiPhoneLine /></p>
          </div>
          <div className="panel">
            <h2 className="text-base">Are you overpaying?</h2>
            <p className="mt-1 text-sm text-ink-600">Paste or upload one quote or invoice. We show any cheaper offer we really have, and you can ask suppliers to beat your price in one click.</p>
            <Link href="/rfq/analyse#check" className="btn-ghost mt-3">Check a quote<Icon name="arrow" size={16} /></Link>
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
