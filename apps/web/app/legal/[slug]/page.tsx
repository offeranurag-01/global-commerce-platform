import { notFound } from 'next/navigation';
import { LEGAL } from '@/lib/legal';
import { ContactForm } from '@/components/ContactForm';
export function generateStaticParams() { return Object.keys(LEGAL).map((slug) => ({ slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const d = LEGAL[slug]; return d ? { title: d.title } : {}; }
export default async function Doc({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = LEGAL[slug];
  if (!d) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl">{d.title}</h1>
      <p className="mt-2 text-xs text-ink-500">Draft pending legal review.</p>
      <div className="mt-6 space-y-4 text-ink-700">{d.body.map((p, i) => <p key={i}>{p}</p>)}</div>
      {slug === 'contact' && <ContactForm />}
    </article>
  );
}
