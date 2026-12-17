'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';

/**
 * The universal purchasing search on the homepage: one box for anything a person or a business wants to buy.
 * It opens the AI shopping assistant, which only answers from real catalogue offers.
 */
export function AiSearch({ examples }: { examples: string[] }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const go = (text: string) => { const t = text.trim(); if (t) router.push(`/assistant?q=${encodeURIComponent(t)}`); };
  return (
    <div>
      <form role="search" aria-label="Ask BuySense what you want to buy" onSubmit={(e) => { e.preventDefault(); go(q); }}
        className="flex items-center gap-2 rounded-2xl bg-white p-2 shadow-hero ring-1 ring-black/5 focus-within:ring-2 focus-within:ring-teal-400">
        <Icon name="sparkle" size={22} className="ml-2 text-teal-600" />
        <label htmlFor="ai-q" className="sr-only">What are you looking to buy?</label>
        <input id="ai-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} autoComplete="off"
          placeholder="What are you looking to buy today?" className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-base text-ink-900 placeholder:text-ink-400 focus:outline-none md:text-lg" />
        <button type="submit" className="btn-primary h-11 rounded-xl px-4 md:px-5" aria-label="Ask"><span className="hidden sm:inline">Ask BuySense</span><Icon name="arrow" size={18} /></button>
      </form>
      <ul className="mt-4 flex flex-wrap justify-center gap-2">
        {examples.map((e, i) => <li key={e} className={i > 1 ? 'hidden sm:list-item' : undefined}><button type="button" onClick={() => go(e)} className="chip-dark">{e}</button></li>)}
      </ul>
    </div>
  );
}
