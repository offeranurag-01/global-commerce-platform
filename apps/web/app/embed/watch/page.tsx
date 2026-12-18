import { PriceWatchForm } from '@/components/PriceWatchForm';
import { EmbedFrame } from '@/components/embed/EmbedFrame';

/** Price Watch widget: visitors of a partner site set up a BuySense watch (double opt-in by email). */
export default async function WatchWidget({ searchParams }: { searchParams: Promise<{ q?: string; currency?: string; country?: string }> }) {
  const sp = await searchParams;
  return <EmbedFrame widget="watch"><PriceWatchForm compact source="widget" initialRequest={(sp.q ?? '').slice(0, 300)} initialCurrency={/^[A-Z]{3}$/.test(sp.currency ?? '') ? sp.currency : 'USD'} initialCountry={/^[A-Z]{2}$/.test(sp.country ?? '') ? sp.country : 'US'} /></EmbedFrame>;
}
