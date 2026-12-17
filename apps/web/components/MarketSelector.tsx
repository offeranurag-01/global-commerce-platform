'use client';
import { useEffect, useState } from 'react';
import { COUNTRIES } from '@gacp/core';

/** User-controlled country/currency selection (S14.4). Stored in a cookie; never auto-forced. */
export function MarketSelector({ dark = false }: { dark?: boolean }) {
  const [country, setCountry] = useState('US');
  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); if (m) setCountry(m[1]!); }, []);
  return (
    <label className="flex items-center">
      <span className="sr-only">Country and currency</span>
      <select value={country} onChange={(e) => { setCountry(e.target.value); document.cookie = `market=${e.target.value}; path=/; max-age=31536000; samesite=lax`; location.reload(); }}
        className={`rounded-lg border px-2 py-1.5 text-sm font-medium ${dark ? 'border-white/20 bg-ink-900 text-white' : 'border-ink-200 bg-white text-ink-700'}`}>
        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.currency}</option>)}
      </select>
    </label>
  );
}
