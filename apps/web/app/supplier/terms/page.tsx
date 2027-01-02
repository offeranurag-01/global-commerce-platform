import type { Metadata } from 'next';
import Link from 'next/link';
import { SUPPLIER_TERMS_VERSIONS, currentSupplierTermsVersion, upcomingSupplierTermsVersion } from '@gacp/core';

export const metadata: Metadata = {
  title: 'Supplier terms',
  description: 'BuySense supplier terms: free registration and quoting, commission only on completed orders, dropship terms for US stock.',
  alternates: { canonical: '/supplier/terms' },
};
// The version in force changes by date (new version from 1 Jan 2027), so re-render at least hourly.
export const revalidate = 3600;

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * Public supplier terms (owner item 8). Every published version stays readable: suppliers keep the version they accepted.
 * The text lives in @gacp/core so the portal accepts exactly what is shown here.
 */
export default async function SupplierTermsPage({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  const { version } = await searchParams;
  const current = currentSupplierTermsVersion(); const upcoming = upcomingSupplierTermsVersion();
  const v = (version && SUPPLIER_TERMS_VERSIONS[version]) || current;
  const t = v.terms;
  const others = Object.values(SUPPLIER_TERMS_VERSIONS).filter((x) => x.version !== v.version);
  return (
    <article className="mx-auto max-w-3xl px-4 py-8 text-sm leading-relaxed">
      <h1 className="text-2xl">{t.title}</h1>
      <p className="mt-1 text-ink-500">Version {v.version}{v.version === current.version ? ' (current)' : v.effectiveFrom > current.effectiveFrom ? ` (applies to suppliers who accept from ${day(v.effectiveFrom)})` : ' (still applies to suppliers who accepted it)'}.
        Between {t.party}, and the supplier that accepts them in the <Link href="/supplier" className="underline">supplier portal</Link>.</p>
      {upcoming && v.version === current.version && (
        <p className="mt-3 rounded border border-ink-200 bg-mist p-3 text-ink-700">A new version applies to suppliers who accept from {day(upcoming.effectiveFrom)}:
          {' '}<Link href={`/supplier/terms?version=${upcoming.version}`} className="underline">read version {upcoming.version}</Link>. Suppliers who accepted this version keep it until they accept a newer one.</p>
      )}
      {t.sections.map((s) => (
        <section key={s.heading} className="mt-6">
          <h2 className="text-lg">{s.heading}</h2>
          {s.paragraphs?.map((p) => <p key={p} className="mt-2 text-ink-700">{p}</p>)}
          {s.table && (
            <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs">
              <thead><tr>{s.table.head.map((h) => <th key={h} className="border-b border-ink-200 py-1 pr-3 text-ink-500">{h}</th>)}</tr></thead>
              <tbody>{s.table.rows.map((r) => <tr key={r[0]} className="border-b border-ink-100">{r.map((c, i) => <td key={i} className="py-1 pr-3 align-top">{c}</td>)}</tr>)}</tbody>
            </table></div>
          )}
          {s.bullets && <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-700">{s.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
        </section>
      ))}
      {others.length > 0 && <p className="mt-8 text-ink-500">Other versions: {others.map((o, i) => <span key={o.version}>{i > 0 && ', '}<Link href={`/supplier/terms?version=${o.version}`} className="underline">{o.version}</Link></span>)}.</p>}
      <p className="mt-2 text-ink-500">Questions: email info@buysense.online or <a href="https://wa.me/919151554418" target="_blank" rel="noopener noreferrer" className="underline">WhatsApp +91 91515 54418</a>.</p>
    </article>
  );
}
