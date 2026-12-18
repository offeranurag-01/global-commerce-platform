import { BudgetPlanner } from '@/components/divisions/BudgetPlanner';
import { EmbedFrame } from '@/components/embed/EmbedFrame';

/** Shopping budget calculator widget: the existing budget planner (cheapest real offer per item, in priority order). */
export default async function BudgetWidget({ searchParams }: { searchParams: Promise<{ currency?: string; country?: string }> }) {
  const sp = await searchParams;
  const currency = /^[A-Z]{3}$/.test(sp.currency ?? '') ? sp.currency : 'USD';
  const country = /^[A-Z]{2}$/.test(sp.country ?? '') ? sp.country : 'US';
  return <EmbedFrame widget="budget"><BudgetPlanner defaultCurrency={currency} country={country} /></EmbedFrame>;
}
