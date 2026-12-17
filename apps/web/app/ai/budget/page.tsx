import { market } from '@/lib/api';
import { BudgetPlanner } from '@/components/divisions/BudgetPlanner';
import { PageHero } from '@/components/ui/PageHero';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AI budget planner: fit your shopping list to your budget', description: 'Enter a budget and a list. BuySense finds the cheapest real offer for each item from partner stores and fits them to your budget.', alternates: { canonical: '/ai/budget' } };
const CUR: Record<string, string> = { US: 'USD', IN: 'INR', GB: 'GBP', CA: 'CAD', AU: 'AUD', SG: 'SGD', AE: 'AED', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', IE: 'EUR' };

export default async function BudgetPage() {
  const country = await market();
  return (
    <>
      <PageHero parent={{ href: '/ai', label: 'BuySense AI' }} status="beta" title="AI budget planner" lead="Give your budget and what you need. We pick the cheapest real offer for each item from approved stores, in your order of priority, and show what fits." />
      <div className="container-page max-w-4xl py-10"><BudgetPlanner defaultCurrency={CUR[country] ?? 'USD'} country={country} /></div>
    </>
  );
}
