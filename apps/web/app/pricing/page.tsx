import Link from 'next/link';
import { PageHero } from '@/components/ui/PageHero';
import { EarlyAccessForm } from '@/components/divisions/EarlyAccessForm';
import { api } from '@/lib/api';
import { PLANS, planStatus, API_BETA, type Plan, type PlanStatus } from '@gacp/core';

export const dynamic = 'force-dynamic'; // plan status comes from the API at request time
export const metadata = {
  title: 'Pricing: free to use, optional plans',
  description: 'BuySense is free for shoppers, buyers, suppliers and developers. Optional paid plans are planned; nothing is charged until a plan opens.',
  alternates: { canonical: '/pricing' },
};

type P = Plan & { status: PlanStatus };
const DIV: { code: Plan['division']; title: string; lead: string }[] = [
  { code: 'ai', title: 'BuySense AI', lead: 'A permanent free plan. Optional plans for more AI help.' },
  { code: 'business', title: 'BuySense Business', lead: 'Free registration, listings, supplier search and bulk requests.' },
  { code: 'rfq', title: 'BuySense RFQ', lead: 'Free RFQs for buyers, free quoting for suppliers.' },
  { code: 'api', title: 'BuySense API and MCP', lead: `Free beta now: ${API_BETA.dailyCalls.toLocaleString('en')} calls a day per key. Planned tiers after the beta are below; we will announce any change in advance.` },
];
const price = (p: P) => (p.custom ? 'Custom terms' : p.priceUsd === 0 ? 'Free' : `$${p.priceUsd.toFixed(2)} / month`);
const badge = (s: PlanStatus) => (s === 'planned' ? 'Planned, not charged yet' : s === 'live' ? 'Available' : 'Free now');

export default async function Pricing() {
  const data = await api<{ plans: P[] }>('/pricing');
  const plans: P[] = data?.plans ?? PLANS.map((p) => ({ ...p, status: planStatus(p) }));
  const plannedAi = plans.filter((p) => p.status === 'planned' && p.division === 'ai');
  return (
    <>
      <PageHero title="Pricing" lead="Useful purchasing tools are free. Optional plans are planned for people who want more. Nothing is charged until a plan opens, and every charge is shown before you agree to it." />
      <div className="container-page space-y-10 py-10">
        {DIV.map((d) => (
          <section key={d.code} aria-labelledby={`h-${d.code}`}>
            <h2 id={`h-${d.code}`} className="text-xl">{d.title}</h2>
            <p className="mt-1 text-sm text-ink-600">{d.lead}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {plans.filter((p) => p.division === d.code).map((p) => (
                <article key={p.id} className="card flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base">{p.name}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${p.status === 'planned' ? 'bg-mist text-ink-600' : 'bg-teal-50 text-teal-800'}`}>{badge(p.status)}</span>
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold tabular">{price(p)}</p>
                  <p className="text-xs text-ink-500">{p.audience}</p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-700">{p.includes.map((x) => <li key={x}>{x}</li>)}</ul>
                </article>
              ))}
            </div>
          </section>
        ))}
        <section className="card space-y-2 text-sm text-ink-700">
          <h2 className="text-lg">Commissions, only where agreed</h2>
          <p>Agreements made until 31 December 2026: Business deals 1 to 2% on successful transactions covered by an agreed commercial arrangement. RFQ orders: suppliers pay 0.5 to 1% on successful orders where agreed. Savings-based model: 5% of independently verified savings, where agreed, instead of a commission.</p>
          <p>For agreements made from 1 January 2027: RFQ orders 1.5%, Business deals 2% (1.5% to 2% by agreement), India sourcing desk orders 3% (1.5% to 3% by agreement), savings-based model 15% of verified savings. Agreements made before then keep their rates. See the <Link className="underline" href="/supplier/terms">supplier terms</Link>.</p>
          <p>One fee per transaction at most: we never charge a Business and an RFQ commission on the same order. No fee without a written agreement, no hidden charges, and no subscription renews without your clear consent.</p>
          <p>Shop prices and AI recommendations are never ranked by commission. Some links earn us a commission from partner stores; this is disclosed on every page and never changes your price. Prices are in US dollars; local currencies are planned where our payment provider supports them.</p>
        </section>
        {plannedAi.length > 0 && (
          <EarlyAccessForm division="ai" title="Tell me when a paid AI plan opens" features={plannedAi.map((p) => ({ key: p.id, name: `${p.name} ($${p.priceUsd.toFixed(2)} a month)` }))} />
        )}
        <p className="text-sm text-ink-600">Business terms: <Link className="underline" href="/business">BuySense Business</Link> · API: <Link className="underline" href="/developers">Developers</Link></p>
      </div>
    </>
  );
}
