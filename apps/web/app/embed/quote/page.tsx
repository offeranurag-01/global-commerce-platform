import { QuoteCalculator } from '@/components/embed/QuoteCalculator';
import { EmbedFrame } from '@/components/embed/EmbedFrame';

/** Supplier quotation calculator widget: landed cost per unit across up to 4 quotes. Pure arithmetic in the browser. */
export default async function QuoteWidget({ searchParams }: { searchParams: Promise<{ currency?: string }> }) {
  const currency = /^[A-Z]{3}$/.test((await searchParams).currency ?? '') ? (await searchParams).currency! : 'USD';
  return <EmbedFrame widget="quote"><QuoteCalculator currency={currency} /></EmbedFrame>;
}
