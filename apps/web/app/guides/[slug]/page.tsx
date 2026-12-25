import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CATEGORIES } from '@gacp/core';
import { GUIDES, guideBySlug } from '@/lib/guides';
import { TOOLS, toolHref } from '@/lib/tools';
import { guideLd, ldJson } from '@/lib/seo';

export function generateStaticParams() { return GUIDES.map((g) => ({ slug: g.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = guideBySlug(slug);
  if (!g) return {};
  return { title: g.title, description: g.description, alternates: { canonical: `/guides/${g.slug}` },
    openGraph: { type: 'article', title: g.title, description: g.description, url: `/guides/${g.slug}`, modifiedTime: g.reviewed } };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = guideBySlug(slug);
  if (!g) notFound();
  const tools = g.tools.map((s) => TOOLS.find((t) => t.slug === s)).filter((t): t is NonNullable<typeof t> => !!t && !!toolHref(t));
  const cat = CATEGORIES.find((c) => c.slug === g.category);
  const others = GUIDES.filter((x) => x.slug !== g.slug).slice(0, 3);
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/">Home</Link> › <Link href="/guides">Buying guides</Link></nav>
      <h1 className="mt-3 text-3xl">{g.title}</h1>
      <p className="mt-2 text-xs text-ink-500">By the BuySense editorial team · Last reviewed {new Date(g.reviewed).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · <Link href="/legal/editorial-methodology" className="underline">How we write guides</Link></p>
      <p className="mt-6 rounded-xl bg-teal-50 p-4 text-ink-800"><strong>Short answer:</strong> {g.answer}</p>
      {g.cta && (
        <aside className="mt-6 rounded-xl border border-teal-200 p-4">
          <p className="text-ink-800">{g.cta.text}</p>
          <Link href={g.cta.href} className="btn-primary mt-3 inline-block">{g.cta.label}</Link>
        </aside>
      )}
      {tools.length > 0 && (
        <aside className="mt-6 card">
          <h2 className="text-base">Work it out for yourself</h2>
          <ul className="mt-2 space-y-1 text-sm">{tools.map((t) => <li key={t.slug}><Link href={toolHref(t)!} className="text-teal-700 underline">{t.name}</Link>: {t.blurb}</li>)}</ul>
        </aside>
      )}
      <div className="mt-8 space-y-8 text-ink-700">
        {g.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-xl text-ink-900">{s.h}</h2>
            {s.p.map((p, i) => <p key={i} className="mt-3">{p}</p>)}
            {s.list && <ul className="mt-3 list-disc space-y-1 pl-6">{s.list.map((l) => <li key={l}>{l}</li>)}</ul>}
          </section>
        ))}
        <section>
          <h2 className="text-xl text-ink-900">Questions people ask</h2>
          <dl className="mt-3 space-y-4">{g.faq.map((f) => <div key={f.q}><dt className="font-medium text-ink-900">{f.q}</dt><dd className="mt-1">{f.a}</dd></div>)}</dl>
        </section>
      </div>
      {cat && <p className="mt-10 text-sm">Browse <Link href={`/categories/${cat.slug}`} className="text-teal-700 underline">{cat.name}</Link> to compare offers from approved sellers.</p>}
      <section className="mt-10 border-t border-ink-100 pt-6">
        <h2 className="text-lg">More buying guides</h2>
        <ul className="mt-2 space-y-1 text-sm">{others.map((o) => <li key={o.slug}><Link href={`/guides/${o.slug}`} className="text-teal-700 underline">{o.title}</Link></li>)}</ul>
      </section>
      <p className="mt-8 text-xs text-ink-500">Some links on BuySense are affiliate links. We may earn a commission at no extra cost to you; it never changes our rankings or advice. <Link href="/legal/affiliate-disclosure" className="underline">How we make money</Link></p>
      {guideLd(g).map((ld, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />)}
    </article>
  );
}
