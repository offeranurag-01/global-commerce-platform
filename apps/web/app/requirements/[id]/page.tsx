import Link from 'next/link';
import { notFound } from 'next/navigation';
import { countryName } from '@gacp/core';
import { api, SITE_URL } from '@/lib/api';
import { closing, KIND_BADGE, KIND_LABEL, type Requirement } from '@/lib/requirements';
import { ShareBar } from '@/components/share/ShareBar';
import { Notice } from '@/components/requirements/Notice';

export const dynamic = 'force-dynamic';
const get = async (id: string) => (/^[0-9a-f-]{36}$/.test(id) ? api<Requirement>(`/requirements/${id}`, { revalidate: 300 }) : null);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const r = await get((await params).id); if (!r) return {};
  // Not in search engines: a notice lives for days. The list page is the one to find.
  return { title: r.title.slice(0, 90), description: `${KIND_LABEL[r.kind]}${r.country ? `, ${countryName(r.country)}` : ''}, closes ${closing(r.closesAt)}.`, alternates: { canonical: `/requirements/${r.id}` }, robots: { index: false, follow: true } };
}

export default async function RequirementPage({ params }: { params: Promise<{ id: string }> }) {
  const r = await get((await params).id); if (!r) notFound();
  const where = r.country ? countryName(r.country) : null;
  return (
    <div className="container-page max-w-3xl space-y-6 py-10">
      <div>
        <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/requirements">Open buying requirements</Link></nav>
        <p className="mt-3"><span className={KIND_BADGE[r.kind]}>{KIND_LABEL[r.kind]}</span></p>
        <h1 className="mt-2 text-2xl md:text-3xl">{r.title}</h1>
        {r.details && <p className="mt-3 whitespace-pre-line text-ink-700">{r.details}</p>}
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {r.kind === 'request' && r.quantity && r.quantity > 1 && <div><dt className="text-ink-500">Quantity</dt><dd className="font-medium">{r.quantity.toLocaleString('en')} {r.unit === 'service' ? '' : r.unit ?? 'pieces'}</dd></div>}
          {where && <div><dt className="text-ink-500">Country</dt><dd className="font-medium">{where}</dd></div>}
          <div><dt className="text-ink-500">Closes</dt><dd className="font-medium">{closing(r.closesAt)}{r.kind === 'tender' ? ' (check the exact time in the notice)' : ''}</dd></div>
          {(r.trade || r.category) && <div><dt className="text-ink-500">Trade</dt><dd className="font-medium">{r.trade ?? r.category}</dd></div>}
          {r.publishedOn && <div><dt className="text-ink-500">Published</dt><dd className="font-medium">{closing(r.publishedOn)}</dd></div>}
          {r.source && <div><dt className="text-ink-500">Source</dt><dd>{r.source.name}, {r.source.licence}</dd></div>}
        </dl>
      </div>
      {r.kind === 'tender' ? <Notice id={r.id} /> : <div className="card space-y-3"><h2 className="text-lg">Can you supply this?</h2><p className="text-sm text-ink-600">Quote free in your supplier portal, under open requests. Your quote goes to BuySense, not to the buyer directly. We share names and contacts once an order is final and both sides have agreed to our terms.</p><Link href="/supplier?utm_source=site&utm_campaign=shared-request" className="btn-primary">Quote or register free</Link></div>}
      <div><h2 className="mb-2 text-base">Know a company that could supply this?</h2><ShareBar url={`${SITE_URL}/requirements/${r.id}`} text={`${r.kind === 'tender' ? 'Public tender' : 'Quotes wanted'}${where ? `, ${where}` : ''}: ${r.title} (closes ${closing(r.closesAt)})`} campaign="requirements" /></div>
      <p className="text-xs text-ink-500">{r.kind === 'tender' ? 'Suppliers bid with the public buyer directly. BuySense is not the buyer, and this is not a promise of an order.' : 'A buyer asked us to show this request. It is not a promise of an order.'}</p>
    </div>
  );
}
