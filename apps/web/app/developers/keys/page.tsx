import type { Metadata } from 'next';
import { ApiKeys } from '@/components/procurement/ApiKeys';

export const metadata: Metadata = { title: 'API keys', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-1 text-2xl">API keys</h1>
      <p className="mb-6 text-sm text-ink-600">Keys for the BuySense API and MCP server. Keep them secret: anyone with a key can use your quota.</p>
      <ApiKeys />
    </div>
  );
}
