import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ForgotForm } from '@/components/account/AuthForms';

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl">Reset your password</h1>
      <div className="card mt-6"><Suspense><ForgotForm /></Suspense></div>
    </div>
  );
}
