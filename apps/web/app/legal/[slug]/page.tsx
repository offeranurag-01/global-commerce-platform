import { notFound } from 'next/navigation';
import { LEGAL } from '@/lib/legal';
import { ContactForm } from '@/components/ContactForm';
import { WhatsAppButton } from '@/components/WhatsAppButton';
// Rendered per request so owner settings (RETURN_WINDOW_DAYS, SHIPPING_TIME_TEXT) apply without a rebuild.
export const dynamic = 'force-dynamic';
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
      {slug === 'contact' && <div className="mt-6 flex flex-wrap gap-3"><WhatsAppButton kind="buy" label="Buy: chat on WhatsApp" /><WhatsAppButton kind="supply" label="Supply: chat on WhatsApp" /></div>}
      {slug === 'contact' && <ContactForm />}
    </article>
  );
}
