/** Honest delivery note for the seasonal campaign. No invented cut-off dates. */
export function ChristmasDelivery({ instant, newYear }: { instant?: boolean; newYear?: boolean }) {
  if (instant) return <p className="rounded-xl bg-teal-50 p-4 text-sm text-ink-800"><strong>Many of these arrive instantly.</strong> Digital products, courses and subscriptions are delivered by email or online; physical items show their own delivery estimate.</p>;
  const day = newYear ? 'December 31' : 'December 25';
  return (
    <div className="rounded-xl bg-amber-100 p-4 text-sm text-ink-800">
      <strong>Need it by {day}?</strong> Items marked “Sold by partner store” are delivered by that store, which shows its delivery date at checkout: check it before you pay.
      Items marked “Sold by us” ship from our suppliers and can take two weeks or more to reach the US; the product page shows the estimate.
      {!newYear && <> Too late to ship? See <a href="/christmas/last-minute-digital-gifts" className="underline">digital gifts that arrive instantly</a>.</>}
    </div>
  );
}
