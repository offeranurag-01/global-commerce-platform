import { ReferralForm } from '@/components/ReferralForm';
import { BRAND, api } from '@/lib/api';

export const metadata = { title: `Refer a friend | ${BRAND}`, description: `Give a friend money off their first ${BRAND} order and get a voucher when it arrives.`, alternates: { canonical: '/refer' } };
export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty

interface Terms { enabled: boolean; friendPct: number; friendMaxUsd: number; referrerPct: number; referrerMaxUsd: number; holdDays: number; voucherDays: number }

export default async function ReferPage() {
  const t: Terms = (await api<Terms>('/referrals/terms', { revalidate: 3600 }).catch(() => null))
    ?? { enabled: true, friendPct: 5, friendMaxUsd: 5, referrerPct: 5, referrerMaxUsd: 5, holdDays: 30, voucherDays: 180 };
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <h1 className="text-3xl">Refer a friend</h1>
      {!t.enabled ? <p className="text-ink-600">The referral programme is paused right now.</p> : (
        <>
          <p className="text-lg text-ink-700">Your friend gets <strong>{t.friendPct}% off</strong> their first order (up to ${t.friendMaxUsd}). You get a <strong>{t.referrerPct}% voucher</strong> (up to ${t.referrerMaxUsd}) once their order is paid and {t.holdDays} days have passed.</p>
          <ReferralForm />
          <section className="space-y-2 text-sm text-ink-600">
            <h2 className="text-lg text-ink-900">Terms</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Applies only to items sold and shipped by {BRAND} (checkout on our site). It does not apply to partner offers you buy on another store.</li>
              <li>The friend discount is for the friend’s first paid order, and you can’t use your own link.</li>
              <li>Your voucher is issued {t.holdDays} days after the friend’s order is paid, if it was not cancelled, refunded or disputed. It is valid for {t.voucherDays} days, works with the email address we sent it to, and any unused value stays on it.</li>
              <li>Discounts never take an item below its minimum price, so some items get a smaller discount or none. The discount is shown on the PayPal payment page before you pay.</li>
              <li>We may pause or change the programme; vouchers already issued stay valid until they expire.</li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
