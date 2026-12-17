import type { Metadata } from 'next';
import Link from 'next/link';
import { SUPPLIER_TERMS, SUPPLIER_TERMS_VERSION } from '@gacp/core';

export const metadata: Metadata = {
  title: 'Supplier terms',
  description: 'BuySense supplier terms: free registration and quoting, commission only on completed orders (RFQ 1%, Business 1.5%), dropship terms for US stock.',
  alternates: { canonical: '/supplier/terms' },
};

/** Public supplier terms (owner item 8, approved 17 Dec 2026). The text lives in @gacp/core so the portal accepts exactly this version. */
export default function SupplierTermsPage() {
  const t = SUPPLIER_TERMS;
  return (
    <article className="mx-auto max-w-3xl px-4 py-8 text-sm leading-relaxed">
      <h1 className="text-2xl">{t.title}</h1>
      <p className="mt-1 text-ink-500">Version {SUPPLIER_TERMS_VERSION}. Between {t.party}, and the supplier that accepts them in the <Link href="/supplier" className="underline">supplier portal</Link>.</p>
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
      <p className="mt-8 text-ink-500">Questions: info@buysense.online.</p>
    </article>
  );
}
