import { DivisionPage } from '@/components/divisions/DivisionPage';

export const metadata = { title: 'BuySense RFQ: compare supplier quotations', description: 'Post a request for quotation, then compare supplier quotes on total cost, delivery and terms with AI quotation analysis.', alternates: { canonical: '/rfq' } };

export default function Rfq() { return <DivisionPage code="rfq" />; }
