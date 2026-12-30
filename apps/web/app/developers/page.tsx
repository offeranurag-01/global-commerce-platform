import { DivisionPage } from '@/components/divisions/DivisionPage';
import { AiToolsSection } from '@/components/developers/AiToolsSection';

export const metadata = { title: 'BuySense API for apps and AI agents', description: 'Purchasing infrastructure for applications and AI agents: product search, price comparison and quotation analysis. Free beta: 1,000 calls a day per key. Plus free AI tools and courses from AI for Humanity.', alternates: { canonical: '/developers' } };

export default function Developers() { return <DivisionPage code="api"><AiToolsSection /></DivisionPage>; }
