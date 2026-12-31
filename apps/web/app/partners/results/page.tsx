import type { Metadata } from 'next';
import { PartnerResults } from '@/components/partners/PartnerResults';

export const metadata: Metadata = { title: 'Partner results', robots: { index: false, follow: false } };
export default function Page() {
  return <div className="mx-auto max-w-4xl px-4 py-8"><h1 className="mb-1 text-2xl">Your partner results</h1><p className="mb-6 text-sm text-ink-600">The requests that came through your link, and how far each one is.</p><PartnerResults /></div>;
}
