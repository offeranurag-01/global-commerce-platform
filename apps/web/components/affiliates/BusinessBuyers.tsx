import Link from 'next/link';

/** Affiliates may introduce business buyers under the consultant terms (owner card 29 Dec 2026). That programme has its own free sign-up and code. */
export function BusinessBuyers() {
  return (
    <section className="card text-sm">
      <h2 className="text-base">Know a business that wants to buy?</h2>
      <p className="mt-1 text-ink-700">You can also introduce business buyers. That works with a separate free code, and your share is agreed in writing for each deal.</p>
      <Link href="/partners/consultants" className="mt-2 inline-block underline">See how it works and get a code</Link>
    </section>
  );
}
