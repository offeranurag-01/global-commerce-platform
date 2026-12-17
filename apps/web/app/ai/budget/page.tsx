import Link from 'next/link';
import { market } from '@/lib/api';
import { BudgetPlanner } from '@/components/divisions/BudgetPlanner';
import { StatusBadge } from '@/components/divisions/StatusBadge';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AI budget planner: fit your shopping list to your budget', description: 'Enter a budget and a list. BuySense finds the cheapest real offer for each item from partner stores and fits them to your budget.', alternates: { canonical: '/ai/budget' } };
const CUR: Record<string, string> = { US: 'USD', IN: 'INR', GB: 'GBP', CA: 'CAD', AU: 'AUD', SG: 'SGD', AE: 'AED', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', IE: 'EUR' };

export default async function BudgetPage() {
  const country = await market();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <p className="flex items-center gap-2 text-sm font-medium text-teal-700"><Link href="/ai">BuySense AI</Link> <StatusBadge status="beta" /></p>
      <h1 className="mt-1 text-3xl">AI budget planner</h1>
      <p className="mt-2 text-ink-600">Give your budget and what you need. We pick the cheapest real offer for each item from our partner stores, in your order of priority, and show what fits.</p>
      <div className="mt-6"><BudgetPlanner defaultCurrency={CUR[country] ?? 'USD'} country={country} /></div>
    </div>
  );
}
