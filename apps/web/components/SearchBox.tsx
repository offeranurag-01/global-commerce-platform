'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Header product search. The homepage has its own large AI search (components/home/AiSearch). */
export function SearchBox({ large = false }: { large?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params?.get('q') ?? '');
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }} className="relative flex">
      <label htmlFor={large ? 'q-hero' : 'q'} className="sr-only">Search products, software and deals</label>
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
      <input id={large ? 'q-hero' : 'q'} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products, brands and software" className={`input rounded-r-none border-r-0 pl-9 ${large ? 'py-3 text-base' : 'bg-mist'}`} maxLength={200} />
      <button className="btn-primary rounded-l-none" type="submit">Search</button>
    </form>
  );
}
