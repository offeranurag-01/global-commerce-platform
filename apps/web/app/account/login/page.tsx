import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/account/AuthForms';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl">Sign in</h1>
      <p className="mt-1 text-sm text-ink-600">Sign in to see your orders, saved addresses and price alerts, or your affiliate panel.</p>
      <div className="card mt-6"><Suspense><LoginForm /></Suspense></div>
    </div>
  );
}
