import { notFound } from 'next/navigation';
import { CATEGORIES } from '@gacp/core';
import { api, type SearchResult } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';

export function generateStaticParams() { return CATEGORIES.map((c) => ({ slug: c.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = CATEGORIES.find((x) => x.slug === slug);
  return c ? { title: c.name, alternates: { canonical: `/categories/${c.slug}` } } : {};
}
export const revalidate = 600;

export default async function Category({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = CATEGORIES.find((x) => x.slug === slug);
  if (!c) notFound();
  const r = await api<{ total: number; results: SearchResult[] }>(`/catalog/search?category=${c.slug}`);
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl">{c.name}</h1>
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">{c.children.map((s) => <li key={s} className="rounded-full bg-ink-50 px-3 py-1">{s}</li>)}</ul>
      <div className="mt-8"><ProductGrid items={r?.results ?? []} empty={<>No approved {c.name.toLowerCase()} products yet. Products appear here once partner programmes approve them and prices are verified.</>} /></div>
    </div>
  );
}
