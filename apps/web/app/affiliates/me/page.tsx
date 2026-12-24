import { AffiliateResults } from '@/components/affiliates/AffiliateResults';

export const metadata = { title: 'Your affiliate results', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

export default function AffiliateMe() {
  return <div className="container-page space-y-6 py-10"><h1 className="text-3xl">Your affiliate results</h1><AffiliateResults /></div>;
}
