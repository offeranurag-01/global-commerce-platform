import { QuoteAnalyser } from '@/components/divisions/QuoteAnalyser';
import { OverpayingChecker } from '@/components/divisions/OverpayingChecker';
import { PageHero } from '@/components/ui/PageHero';

export const metadata = { title: 'Are you overpaying? Check a quote, or compare supplier quotes', description: 'Check one quote or invoice for cheaper offers and get suppliers to beat your price, or upload or paste 2 to 5 supplier quotations (PDF or text). AI reads them and BuySense shows the best total offer including shipping, tax, delivery time and warranty.', alternates: { canonical: '/rfq/analyse' } };

export default function Analyse() {
  return (
    <>
      <PageHero parent={{ href: '/rfq', label: 'BuySense RFQ' }} status="beta" title="Compare supplier quotations" lead="AI reads each quote into numbers. Then plain arithmetic, shown in full, compares total cost, delivery, warranty and payment terms and picks the best commercial offer. Upload PDFs or paste text. Download the result as CSV or save it as PDF. Free; quotes are not stored." />
      <div className="container-page space-y-10 py-10"><OverpayingChecker /><QuoteAnalyser /></div>
    </>
  );
}
