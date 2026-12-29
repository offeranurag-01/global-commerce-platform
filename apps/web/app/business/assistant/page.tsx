import Link from 'next/link';
import { PageHero } from '@/components/ui/PageHero';
import { EngagedView } from '@/components/EngagedView';
import { Icon } from '@/components/ui/Icon';
import { PurchasingAssistant } from '@/components/divisions/PurchasingAssistant';

export const metadata = { title: 'Free AI purchasing assistant for businesses', description: 'Describe what your business needs to buy in your own words. The assistant writes a clear request, asks for missing details and sends it to BuySense when you say so. Free, no account.', alternates: { canonical: '/business/assistant' } };

export default async function BusinessAssistant({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? '').slice(0, 500);
  return (
    <>
      <EngagedView step="assist_page_engaged" />
      <PageHero parent={{ href: '/business', label: 'BuySense Business' }} status="beta" title="Your free purchasing assistant" lead="Tell it what your business needs, as you would tell a colleague. It writes the request, shows what is missing, and you send it. Any product or service, no account, no charge." />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_340px]">
        <PurchasingAssistant initial={q} />
        <aside className="space-y-4">
          <div className="panel">
            <h2 className="text-base">What happens next</h2>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-ink-600">
              <li>You check the request and send it.</li>
              <li>You confirm by email. Only then do we start.</li>
              <li>We search for suppliers and email you what we have found within 24-48 hours: a search update, not a quote.</li>
              <li>Suppliers may quote. You decide.</li>
            </ol>
          </div>
          <div className="panel">
            <h2 className="text-base">Already have a quote?</h2>
            <p className="mt-1 text-sm text-ink-600">Check one quote or compare up to five on total cost.</p>
            <Link href="/rfq/analyse" className="btn-ghost mt-3">Check quotes<Icon name="arrow" size={16} /></Link>
          </div>
          <p className="px-1 text-sm text-ink-600">Shopping for yourself? <Link href={q ? `/search?q=${encodeURIComponent(q.slice(0, 200))}` : '/search'} className="link">Search the shop</Link>.</p>
          <ul className="space-y-2 px-1 text-sm text-ink-600">
            <li className="flex gap-2"><Icon name="shield" size={18} className="text-teal-700" />It never orders, pays or accepts a quote for you.</li>
            <li className="flex gap-2"><Icon name="check" size={18} className="text-teal-700" />It never makes up prices or suppliers, and we can’t promise a match for every request.</li>
          </ul>
        </aside>
      </div>
    </>
  );
}
