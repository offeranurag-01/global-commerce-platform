import Link from 'next/link';
import { notFound } from 'next/navigation';
import { countryName } from '@gacp/core';
import { api, SITE_URL } from '@/lib/api';
import { closing, type Requirement } from '@/lib/requirements';
import { ShareBar } from '@/components/share/ShareBar';
import { Notice } from '@/components/requirements/Notice';

export const dynamic = 'force-dynamic';
const get = async (id: string) => (/^[0-9a-f-]{36}$/.test(id) ? api<Requirement>(`/requirements/${id}`, { revalidate: 300 }) : null);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const r = await get((await params).id); if (!r) return {};
  // Not in search engines: a notice lives for days. The list page is the one to find.
  return { title: r.title.slice(0, 90), description: `Public tender${r.country ? `, ${countryName(r.country)}` : ''}, closes ${closing(r.closesAt)}.`, alternates: { canonical: `/requirements/${r.id}` }, robots: { index: false, follow: true } };
}

export default async function RequirementPage({ params }: { params: Promise<{ id: string }> }) {
  const r = await get((await params).id); if (!r) notFound();
  const where = r.country ? countryName(r.country) : null;
  return (
    <div className="container-page max-w-3xl space-y-6 py-10">
      <div>
        <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/requirements">Open buying requirements</Link></nav>
        <p className="mt-3"><span className="badge bg-teal-50 text-teal-800">Public tender</span></p>
        <h1 className="mt-2 text-2xl md:text-3xl">{r.title}</h1>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {where && <div><dt className="text-ink-500">Country</dt><dd className="font-medium">{where}</dd></div>}
          <div><dt className="text-ink-500">Closes</dt><dd className="font-medium">{closing(r.closesAt)} (check the exact time in the notice)</dd></div>
          {(r.trade || r.category) && <div><dt className="text-ink-500">Trade</dt><dd className="font-medium">{r.trade ?? r.category}</dd></div>}
          {r.publishedOn && <div><dt className="text-ink-500">Published</dt><dd className="font-medium">{closing(r.publishedOn)}</dd></div>}
          <div><dt className="text-ink-500">Source</dt><dd>{r.source.name}, {r.source.licence}</dd></div>
        </dl>
      </div>
      <Notice id={r.id} />
      <div><h2 className="mb-2 text-base">Know a company that could supply this?</h2><ShareBar url={`${SITE_URL}/requirements/${r.id}`} text={`Public tender${where ? `, ${where}` : ''}: ${r.title} (closes ${closing(r.closesAt)})`} campaign="requirements" /></div>
      <p className="text-xs text-ink-500">Suppliers bid with the public buyer directly. BuySense is not the buyer, and this is not a promise of an order.</p>
    </div>
  );
}
