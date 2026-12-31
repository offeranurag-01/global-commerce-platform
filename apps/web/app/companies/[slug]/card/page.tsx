import Link from 'next/link';
import { notFound } from 'next/navigation';
import { countryName } from '@gacp/core';
import { SITE_URL } from '@/lib/api';
import { companyUrl, getCompany, qrSvg } from '@/lib/company-share';
import { ShareBar } from '@/components/share/ShareBar';
import { PrintButton } from '@/components/share/PrintButton';
import { PrintStyles } from '@/components/share/PrintStyles';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCompany((await params).slug); if (!c) return {};
  return { title: `${c.company}: digital visiting card`, description: `${c.company}, ${countryName(c.country_code)}. ${c.categories.slice(0, 4).join(', ')}`.slice(0, 160), alternates: { canonical: `/companies/${c.slug}` }, robots: { index: false, follow: true } };
}

/** Digital visiting card: public facts of the company page only, never a contact name, email or phone. */
export default async function CompanyCard({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCompany((await params).slug); if (!c) notFound();
  const qr = await qrSvg(companyUrl(c.slug, 'card'));
  return (
    <div className="container-page max-w-xl py-10">
      <PrintStyles />
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-lift print:shadow-none">
        <div className="bg-ink-900 px-6 py-5 text-white">
          <h1 className="text-2xl text-white">{c.company}</h1>
          <p className="mt-1 text-sm text-ink-200">{c.kind === 'other' ? '' : `${c.kind.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase())} · `}{countryName(c.country_code)}</p>
        </div>
        <div className="flex items-start gap-5 p-6">
          <div className="min-w-0 flex-1 text-sm">
            {c.categories.length > 0 && <p><strong>Sells:</strong> {c.categories.slice(0, 8).join(', ')}</p>}
            {c.buys.length > 0 && <p className="mt-2"><strong>Buys:</strong> {c.buys.slice(0, 5).join(', ')}</p>}
            {c.website && <p className="mt-2 break-words"><a className="link" href={c.website} rel="nofollow noopener" target="_blank">{c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></p>}
            {c.verified_at && <p className="mt-3 font-medium text-teal-800">✓ Verified on BuySense</p>}
          </div>
          <div className="w-32 shrink-0 text-center"><div role="img" aria-label={`QR code of the BuySense page of ${c.company}`} className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} /><p className="text-xs text-ink-500">Scan for a quote</p></div>
        </div>
        <p className="flex items-center justify-end gap-2 border-t border-line px-6 py-3 text-xs text-ink-500">Card by
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/buysense-logo-light.svg" alt="BuySense" width={88} height={20} /></p>
      </section>
      <div className="mt-6 space-y-4 print:hidden">
        <ShareBar url={`${SITE_URL}/companies/${c.slug}/card`} text={`${c.company}, ${countryName(c.country_code)}: what we sell and how to ask for a quote`} campaign="supplier-sharing" />
        <div className="flex flex-wrap gap-2"><PrintButton label="Print or save as PDF" /><Link className="btn-ghost" href={`/companies/${c.slug}`}>Full page and quote request</Link><Link className="btn-ghost" href={`/companies/${c.slug}/catalogue`}>Catalogue</Link></div>
        <p className="text-sm text-ink-600">Want a card like this for your business? <Link className="link" href="/supplier?utm_source=supplier-card&utm_campaign=supplier-sharing">Register free</Link>.</p>
      </div>
    </div>
  );
}
