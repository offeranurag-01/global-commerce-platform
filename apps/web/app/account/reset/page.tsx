import type { Metadata } from 'next';
import { ResetLinkForm } from '@/components/account/AuthForms';

export const metadata: Metadata = { title: 'Set a new password', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function Page() {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl">Set a new password</h1>
      <div className="card mt-6"><ResetLinkForm /></div>
    </div>
  );
}
