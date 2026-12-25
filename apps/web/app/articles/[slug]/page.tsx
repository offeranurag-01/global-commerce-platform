import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { api } from '@/lib/api';
import { Markdown } from '@/lib/md';

export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty
interface Article { slug: string; title: string; kind: string; body_md: string; published_at: string; updated_at: string }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const a = await api<Article>(`/catalog/articles/${(await params).slug}`, { revalidate: 900 });
  if (!a) return {};
  const description = a.body_md.replace(/[#*[\]()\/]/g, '').replace(/\s+/g, ' ').slice(0, 155);
  return { title: a.title, description, alternates: { canonical: `/articles/${a.slug}` }, openGraph: { type: 'article', title: a.title, url: `/articles/${a.slug}`, modifiedTime: a.updated_at } };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await api<Article>(`/catalog/articles/${slug}`, { revalidate: 900 });
  if (!a) notFound();
  if (a.slug !== slug) permanentRedirect(`/articles/${a.slug}`); // a duplicate that was archived in favour of this guide
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/">Home</Link> › <Link href="/guides">Buying guides</Link></nav>
      <h1 className="mt-3 text-3xl">{a.title}</h1>
      <p className="mt-2 text-xs text-ink-500">Published {new Date(a.published_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · Written with AI from our catalogue data · <Link href="/legal/editorial-methodology" className="underline">How we write guides</Link></p>
      <div className="mt-6 text-ink-800"><Markdown source={a.body_md} /></div>
    </article>
  );
}
