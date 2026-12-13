'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

export function SearchBox({ large = false }: { large?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params?.get('q') ?? '');
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }} className="flex gap-2">
      <label htmlFor={large ? 'q-hero' : 'q'} className="sr-only">Search products, software and deals</label>
      <input id={large ? 'q-hero' : 'q'} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products, software, templates…" className={`input ${large ? 'py-3 text-base' : ''}`} maxLength={200} />
      <button className="btn-primary" type="submit">Search</button>
    </form>
  );
}
