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
  return { title: `${c.company}: catalogue`, description: `What ${c.company} (${countryName(c.country_code)}) sells. Ask for a quote through BuySense.`.slice(0, 160), alternates: { canonical: `/companies/${c.slug}` }, robots: { index: false, follow: true } };
}

/** Catalogue sheet with a QR code, to print or save as PDF. Item names only, as the business agreed; prices come with a quote. */
export default async function CompanyCatalogue({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCompany((await params).slug, true); if (!c) notFound();
  const qr = await qrSvg(companyUrl(c.slug, 'catalogue'));
  return (
    <div className="container-page max-w-3xl py-10 print:py-0">
      <PrintStyles />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <PrintButton label="Print or save as PDF" />
        <ShareBar url={`${SITE_URL}/companies/${c.slug}/catalogue`} text={`${c.company}: catalogue`} campaign="supplier-sharing" />
      </div>
      <header className="flex items-start justify-between gap-6 border-b-4 border-teal-700 pb-5">
        <div className="min-w-0"><p className="eyebrow">Catalogue</p><h1 className="mt-1 text-3xl">{c.company}</h1>
          <p className="mt-1 text-sm text-ink-600">{countryName(c.country_code)}{c.website ? ` · ${c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}` : ''}{c.verified_at ? ' · verified on BuySense' : ''}</p></div>
        <div className="w-28 shrink-0 text-center"><div role="img" aria-label={`QR code of the BuySense page of ${c.company}`} className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} /><p className="text-xs text-ink-500">Scan for a quote</p></div>
      </header>
      {c.description && <p className="mt-5 whitespace-pre-line">{c.description}</p>}
      {c.categories.length > 0 && <section className="mt-6"><h2 className="text-lg">What we sell</h2><p className="mt-1">{c.categories.join(', ')}</p></section>}
      {c.items.length > 0 && <section className="mt-6"><h2 className="text-lg">Items</h2><ul className="mt-2 list-disc gap-x-8 pl-5 text-sm sm:columns-2 print:columns-2">{c.items.map((t, i) => <li key={i} className="break-inside-avoid py-0.5">{t}</li>)}</ul></section>}
      {c.ships_to.length > 0 && <section className="mt-6"><h2 className="text-lg">Ships to</h2><p className="mt-1 text-sm">{c.ships_to.map((x) => countryName(x)).join(', ')}</p></section>}
      <section className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-ink-600">
        <p>Prices on request: scan the code or open <Link className="link" href={`/companies/${c.slug}`}>{SITE_URL.replace(/^https?:\/\//, '')}/companies/{c.slug}</Link></p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/buysense-logo-light.svg" alt="BuySense" width={105} height={24} />
      </section>
    </div>
  );
}
