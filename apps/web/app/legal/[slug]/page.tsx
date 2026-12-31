import { AiPhoneLine } from '@/components/AiPhoneLine';
import { notFound } from 'next/navigation';
import { LEGAL, isUnreviewedPolicy } from '@/lib/legal';
import { ContactForm } from '@/components/ContactForm';
import { WhatsAppButton } from '@/components/WhatsAppButton';
// Rendered per request so owner settings (RETURN_WINDOW_DAYS, SHIPPING_TIME_TEXT) apply without a rebuild.
export const dynamic = 'force-dynamic';
/** First sentences of the page, cut at a word. */
const legalDescription = (body: string[]) => { const t = body.join(' '); return t.length <= 155 ? t : `${t.slice(0, 154).replace(/\s+\S*$/, '')}…`; };
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const d = LEGAL[slug]; return d ? { title: d.title, description: legalDescription(d.body), alternates: { canonical: `/legal/${slug}` } } : {}; }
export default async function Doc({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = LEGAL[slug];
  if (!d) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl">{d.title}</h1>
      {isUnreviewedPolicy(slug) && <p className="mt-2 text-xs text-ink-500">Draft pending legal review.</p>}
      <div className="mt-6 space-y-4 text-ink-700">{d.body.map((p, i) => <p key={i}>{p}</p>)}</div>
      {slug === 'contact' && <div className="mt-6 flex flex-wrap gap-3"><WhatsAppButton kind="buy" label="Buy: chat on WhatsApp" /><WhatsAppButton kind="supply" label="Supply: chat on WhatsApp" /></div>}
      {slug === 'contact' && <p className="mt-4 text-sm"><AiPhoneLine /> (an AI voice assistant, not a person).</p>}
      {slug === 'contact' && <ContactForm />}
    </article>
  );
}
