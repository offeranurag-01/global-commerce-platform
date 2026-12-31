import type { Metadata } from 'next';
import { Dashboard } from '@/components/account/Dashboard';
import { AiToolsBanner } from '@/components/ai-tools/AiTools';

export const metadata: Metadata = { title: 'My account', robots: { index: false, follow: false } };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-2xl">My account</h1>
      <Dashboard />
      <div className="mt-8"><AiToolsBanner from="account" /></div>
    </div>
  );
}
