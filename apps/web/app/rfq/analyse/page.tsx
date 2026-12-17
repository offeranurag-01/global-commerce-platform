import { QuoteAnalyser } from '@/components/divisions/QuoteAnalyser';
import { PageHero } from '@/components/ui/PageHero';

export const metadata = { title: 'AI quotation analysis: compare supplier quotes', description: 'Paste 2 to 5 supplier quotations. AI reads them and BuySense shows the best total offer including shipping, tax, delivery time and warranty.', alternates: { canonical: '/rfq/analyse' } };

export default function Analyse() {
  return (
    <>
      <PageHero parent={{ href: '/rfq', label: 'BuySense RFQ' }} status="beta" title="Compare supplier quotations" lead="AI reads each quote into numbers. Then plain arithmetic, shown in full, compares total cost, delivery, warranty and payment terms and picks the best commercial offer. Free; quotes are not stored." />
      <div className="container-page py-10"><QuoteAnalyser /></div>
    </>
  );
}
