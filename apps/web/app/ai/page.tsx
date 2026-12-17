import { DivisionPage } from '@/components/divisions/DivisionPage';

export const metadata = { title: 'BuySense AI: your personal purchasing assistant', description: 'An AI assistant that finds, compares and plans purchases within your budget. You always decide and pay. Free tier live; Pro in early access.', alternates: { canonical: '/ai' } };

export default function Ai() { return <DivisionPage code="ai" />; }
