import Link from 'next/link';
import { notFound } from 'next/navigation';
import { countryName as country } from '@gacp/core';
import { SITE_URL } from '@/lib/api';
import { getCompany as get } from '@/lib/company-share';
import { ShareBar } from '@/components/share/ShareBar';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const c = await get((await params).slug);
  if (!c) return {};
  const what = c.categories.slice(0, 4).join(', ');
  return { title: `${c.company}: ${c.kind.replace(/_/g, ' ')} in ${country(c.country_code)}`, description: `${c.company}, ${country(c.country_code)}.${what ? ` Sells ${what}.` : ''} Verified on BuySense. Request a quote.`.slice(0, 160),
    alternates: { canonical: `/companies/${c.slug}` } };
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = await get((await params).slug);
  if (!c) notFound();
  const quote = `/rfq/new?product=${encodeURIComponent((c.categories[0] ?? c.items[0] ?? '').slice(0, 300))}&to=${c.slug}`;
  const ld = { '@context': 'https://schema.org', '@type': 'Organization', name: c.company, url: c.website ?? `${SITE_URL}/companies/${c.slug}`, address: { '@type': 'PostalAddress', addressCountry: c.country_code } };
  return (
    <div className="container-page max-w-3xl py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/">Home</Link> › <Link href="/companies">Business directory</Link></nav>
      <h1 className="mt-3 text-3xl">{c.company}</h1>
      <p className="mt-1 text-sm text-ink-600">{c.kind.replace(/_/g, ' ')} · {country(c.country_code)} · <span className="text-teal-800">verified by BuySense{c.verified_at ? ` on ${new Date(c.verified_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</span></p>
      {c.website && <p className="mt-2 text-sm"><a href={c.website} rel="nofollow noopener" target="_blank" className="underline">{c.website.replace(/^https?:\/\//, '')}</a></p>}
      {c.description && <p className="mt-4 whitespace-pre-line text-ink-800">{c.description}</p>}
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {c.categories.length > 0 && <div className="card"><dt className="font-semibold">Sells</dt><dd className="mt-1 text-sm text-ink-700">{c.categories.join(', ')}</dd></div>}
        {c.buys.length > 0 && <div className="card"><dt className="font-semibold">Buys</dt><dd className="mt-1 text-sm text-ink-700">{c.buys.join(', ')}</dd></div>}
        {c.ships_to.length > 0 && <div className="card"><dt className="font-semibold">Ships to</dt><dd className="mt-1 text-sm text-ink-700">{c.ships_to.slice(0, 30).map(country).join(', ')}{c.ships_to.length > 30 ? ` and ${c.ships_to.length - 30} more` : ''}</dd></div>}
        {c.items.length > 0 && <div className="card sm:col-span-2"><dt className="font-semibold">From the catalogue</dt><dd className="mt-1 text-sm text-ink-700">{c.items.join(' · ')}</dd></div>}
      </dl>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href={quote} className="btn-primary">Request a quote</Link>
        <Link href="/supplier" className="btn-ghost">Get a free page for your business</Link>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm"><Link className="link" href={`/companies/${c.slug}/card`}>Visiting card with QR code</Link><Link className="link" href={`/companies/${c.slug}/catalogue`}>Catalogue to print or save</Link></div>
      <div className="mt-4"><ShareBar url={`${SITE_URL}/companies/${c.slug}`} text={`${c.company}, ${country(c.country_code)}`} campaign="supplier-sharing" /></div>
      <p className="mt-4 text-xs text-ink-500">Your request goes to {c.company} and to other verified suppliers that match it. Quotes come through BuySense; suppliers don't see your email address.</p>
    </div>
  );
}
