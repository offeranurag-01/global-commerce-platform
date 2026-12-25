import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SignupForm } from '@/components/account/AuthForms';

export const metadata: Metadata = { title: 'Create your account', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl">Create your account</h1>
      <p className="mt-1 text-sm text-ink-600">For shoppers, business buyers, suppliers, consultants and affiliates. Choose what you&apos;re registering as below.</p>
      <div className="card mt-6"><Suspense><SignupForm /></Suspense></div>
    </div>
  );
}
