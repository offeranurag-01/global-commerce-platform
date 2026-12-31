import Link from 'next/link';
import { notFound } from 'next/navigation';
import { countryName, OFFER_KINDS } from '@gacp/core';
import { api, SITE_URL } from '@/lib/api';
import { closing, type Offer } from '@/lib/requirements';
import { ShareBar } from '@/components/share/ShareBar';
import { RfqForm } from '@/components/divisions/RfqForm';

export const dynamic = 'force-dynamic';
const get = async (id: string) => (/^[0-9a-f-]{36}$/.test(id) ? api<Offer>(`/offers/${id}`, { revalidate: 60 }) : null);
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const o = await get((await params).id); if (!o) return {};
  return { title: o.title.slice(0, 90), description: `${OFFER_KINDS[o.kind]}, ${countryName(o.country)}. Ask through BuySense until ${closing(o.expiresAt)}.`, alternates: { canonical: `/offers/${o.id}` }, robots: { index: false, follow: true } };
}

export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const o = await get((await params).id); if (!o) notFound();
  return (
    <div className="container-page max-w-3xl space-y-6 py-10">
      <div>
        <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/offers">Supplier offers</Link></nav>
        <p className="mt-3"><span className="badge bg-teal-50 text-teal-800">{OFFER_KINDS[o.kind]}</span></p>
        <h1 className="mt-2 text-2xl md:text-3xl">{o.title}</h1>
        <p className="mt-3 whitespace-pre-line text-ink-700">{o.details}</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {o.quantity && <div><dt className="text-ink-500">Quantity</dt><dd className="font-medium">{o.quantity}</dd></div>}
          <div><dt className="text-ink-500">Supplier</dt><dd className="font-medium">Verified by BuySense, {countryName(o.country)}</dd></div>
          <div><dt className="text-ink-500">Open until</dt><dd className="font-medium">{closing(o.expiresAt)}</dd></div>
          <div><dt className="text-ink-500">Reference</dt><dd className="font-medium">{o.ref}</dd></div>
        </dl>
      </div>
      <ShareBar url={`${SITE_URL}/offers/${o.id}`} text={`${OFFER_KINDS[o.kind]}: ${o.title}`} campaign="offers" />
      <div>
        <h2 className="mb-1 text-xl">{o.kind === 'distributor' ? 'Ask about distributing this' : 'Ask for a quote'}</h2>
        <p className="mb-4 text-sm text-ink-600">Your enquiry comes to BuySense. We share names and contacts once an order is final and both sides have agreed to our terms.</p>
        <RfqForm defaultProduct={o.title} defaultDetails={`About offer ${o.ref} on BuySense (${OFFER_KINDS[o.kind].toLowerCase()}).`} />
      </div>
    </div>
  );
}
