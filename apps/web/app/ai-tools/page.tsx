import { AiToolsHero } from '@/components/ai-tools/AiTools';
import { AiToolsBrowser } from '@/components/ai-tools/AiToolsBrowser';
import { TOOL_COUNT } from '@/lib/ai4human';

export const metadata = {
  title: 'Free AI tools for buyers, suppliers and businesses',
  description: `${TOOL_COUNT} free AI tools for quotations, invoices, spreadsheets, documents and product pictures, plus business automations and 135 short courses. Powered by AI for Humanity.`,
  alternates: { canonical: '/ai-tools' },
};

export default function AiTools() {
  return (
    <div className="container-page section">
      <AiToolsHero as="h1" />
      <AiToolsBrowser />
    </div>
  );
}
