'use client';
import { useId, useMemo, useRef, useState } from 'react';
import { WORLD_COUNTRIES, COUNTRY_REGIONS, countryName, isServedCountry } from '@gacp/core';

/**
 * Searchable country pickers (owner 18 Dec 2026: "dropdown list with search option" instead of typed 2-letter codes).
 * People type a name or code, pick from the list, and the form gets ISO codes. No free text reaches the API.
 */
type Option = { key: string; label: string; codes: string[] };
const COUNTRY_OPTIONS: Option[] = WORLD_COUNTRIES.map(([code, name]) => ({ key: code, label: `${name} (${code})`, codes: [code] }))
  .sort((a, b) => a.label.localeCompare(b.label));
/** Where a business can be based: the countries we work with. */
const BASE_OPTIONS = COUNTRY_OPTIONS.filter((o) => isServedCountry(o.key));
const REGION_OPTIONS: Option[] = COUNTRY_REGIONS.map((r) => ({ key: `region:${r.id}`, label: r.name, codes: r.codes }));

function matches(options: Option[], q: string, limit: number): Option[] {
  const t = q.trim().toLowerCase();
  if (!t) return options.slice(0, limit);
  const starts = options.filter((o) => o.label.toLowerCase().startsWith(t) || o.key.toLowerCase() === t);
  const rest = options.filter((o) => !starts.includes(o) && o.label.toLowerCase().includes(t));
  return [...starts, ...rest].slice(0, limit);
}

function Listbox({ id, options, active, onPick }: { id: string; options: Option[]; active: number; onPick: (o: Option) => void }) {
  return (
    <ul id={id} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-ink-100 bg-white py-1 text-sm shadow-lg">
      {options.length === 0 && <li className="px-3 py-2 text-ink-500">No match. Try the country's English name.</li>}
      {options.map((o, i) => (
        <li key={o.key} role="option" aria-selected={i === active}
          onMouseDown={(e) => { e.preventDefault(); onPick(o); }}
          className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-teal-50 text-teal-900' : 'hover:bg-ink-50'}`}>{o.label}</li>
      ))}
    </ul>
  );
}

/** One country. Submits `name` = ISO code through a hidden input. */
export function CountrySelect({ name, label, defaultValue = '', required }: { name: string; label: string; defaultValue?: string; required?: boolean }) {
  const listId = useId();
  const [code, setCode] = useState(defaultValue.toUpperCase());
  const [query, setQuery] = useState(defaultValue ? `${countryName(defaultValue)} (${defaultValue.toUpperCase()})` : '');
  const [open, setOpen] = useState(false); const [active, setActive] = useState(0);
  const opts = useMemo(() => matches(BASE_OPTIONS, code && query === `${countryName(code)} (${code})` ? '' : query, 50), [query, code]);
  const input = useRef<HTMLInputElement>(null);
  function pick(o: Option) { setCode(o.key); setQuery(o.label); setOpen(false); input.current?.setCustomValidity(''); }
  return (
    <label className="relative text-sm">{label}
      <input ref={input} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        placeholder="Type to search, e.g. United States" value={query} required={required} className="input mt-1"
        onFocus={(e) => { e.currentTarget.select(); setOpen(true); setActive(0); }}
        onBlur={() => { setOpen(false); if (code) setQuery(`${countryName(code)} (${code})`); else setQuery(''); }}
        onChange={(e) => { setQuery(e.target.value); setCode(''); setOpen(true); setActive(0); e.currentTarget.setCustomValidity(required ? 'Choose a country from the list.' : ''); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, opts.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && open && opts[active]) { e.preventDefault(); pick(opts[active]!); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      <input type="hidden" name={name} value={code} />
      {open && <Listbox id={listId} options={opts} active={active} onPick={pick} />}
    </label>
  );
}

/**
 * Several countries, with regions (Europe, North America…) that add all their countries at once. Submits `name` as a
 * comma-separated list of ISO codes; an empty list means worldwide.
 */
export function CountryMultiSelect({ name, label, defaultValue = [] }: { name: string; label: string; defaultValue?: string[] }) {
  const listId = useId();
  const [codes, setCodes] = useState<string[]>(defaultValue.map((c) => c.toUpperCase()));
  const [query, setQuery] = useState(''); const [open, setOpen] = useState(false); const [active, setActive] = useState(0);
  // Regions first when nothing is typed; otherwise names that start with the text come first (so "canad" picks Canada, not North America).
  const opts = useMemo(() => query.trim()
    ? matches([...REGION_OPTIONS, ...COUNTRY_OPTIONS.filter((o) => !codes.includes(o.key))], query, 60)
    : [...REGION_OPTIONS, ...COUNTRY_OPTIONS.filter((o) => !codes.includes(o.key))].slice(0, 60), [query, codes]);
  function pick(o: Option) { setCodes((c) => [...c, ...o.codes.filter((x) => !c.includes(x))].slice(0, 250)); setQuery(''); setActive(0); }
  return (
    <div className="relative text-sm">
      <label htmlFor={`${listId}-in`}>{label}</label>
      <div className="input mt-1 flex min-h-[2.5rem] flex-wrap items-center gap-1">
        {codes.length === 0 && !query && <span className="text-ink-500">Worldwide</span>}
        {codes.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 text-xs">
            {countryName(c)}
            <button type="button" aria-label={`Remove ${countryName(c)}`} className="text-ink-500 hover:text-danger" onClick={() => setCodes((x) => x.filter((y) => y !== c))}>×</button>
          </span>
        ))}
        <input id={`${listId}-in`} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
          placeholder={codes.length ? 'Add more…' : 'Search a country or region'} value={query} className="min-w-[8rem] flex-1 border-0 p-0 text-sm focus:outline-none focus:ring-0"
          onFocus={() => { setOpen(true); setActive(0); }} onBlur={() => setOpen(false)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, opts.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); if (open && opts[active]) pick(opts[active]!); }
            else if (e.key === 'Backspace' && !query && codes.length) setCodes((x) => x.slice(0, -1));
            else if (e.key === 'Escape') setOpen(false);
          }} />
      </div>
      <p className="mt-1 text-xs text-ink-500">
        {codes.length ? `${codes.length} countr${codes.length === 1 ? 'y' : 'ies'}. ` : 'Leave empty if you ship worldwide. '}
        Pick a region to add all its countries.{codes.length > 0 && <> <button type="button" className="underline" onClick={() => setCodes([])}>Clear (worldwide)</button></>}
      </p>
      <input type="hidden" name={name} value={codes.join(',')} />
      {open && <Listbox id={listId} options={opts} active={active} onPick={pick} />}
    </div>
  );
}
