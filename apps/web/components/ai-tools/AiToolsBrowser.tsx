'use client';
import { useMemo, useState } from 'react';
import { ai4hLink, TOOL_GROUPS, AUTOMATION_AREAS, COURSE_GROUPS, NEXT_STEP } from '@/lib/ai4human';
import Link from 'next/link';
import { ToolCard } from './AiTools';

const norm = (s: string) => s.toLowerCase();

/** Owner 30 Dec (C): search and folding groups, so the long list reads well on a phone. Searches what this page lists only. */
export function AiToolsBrowser() {
  const [q, setQ] = useState('');
  const t = norm(q.trim());
  const hit = (...s: string[]) => !t || s.some((x) => norm(x).includes(t));
  const groups = useMemo(() => TOOL_GROUPS.map((g) => ({ ...g, tools: g.tools.filter((x) => hit(x.name, x.text, g.name)) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const areas = AUTOMATION_AREAS.filter((a) => hit(a.name, ...a.examples));
  const courses = COURSE_GROUPS.filter((c) => hit(c.name, ...c.examples));
  const found = groups.reduce((n, g) => n + g.tools.length, 0) + areas.length + courses.length;

  return (
    <div className="mt-8">
      <label className="relative block">
        <span className="sr-only">Search the tools</span>
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400">🔍</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search 34 tools, automation areas and courses…"
          className="w-full rounded-xl border border-ink-200 bg-white py-3 pl-10 pr-4 text-base shadow-sm focus:border-teal-700 focus:outline-none" />
      </label>
      <p className="mt-2 text-xs text-ink-500">This searches the tools, areas and courses on this page. All 1,160 automations and 135 courses are on <a href={ai4hLink('/automations', 'search-more')} target="_blank" rel="noopener" className="underline">ai4human.in</a>.</p>
      {t && found === 0 && <p className="mt-6 text-sm text-ink-600">Nothing here matches &ldquo;{q}&rdquo;. Try <a href={ai4hLink('/automations', 'search-none')} target="_blank" rel="noopener" className="font-semibold text-teal-700 underline">all automations on ai4human.in ↗</a>, or <Link href="/rfq/new?utm_source=ai-tools&utm_campaign=search-none" className="font-semibold text-teal-700 underline">ask BuySense for it</Link>.</p>}

      {groups.filter((g) => g.tools.length).map((g, i) => (
        <details key={g.key + (t ? '-q' : '')} id={g.key} open={!!t || i === 0} className="group mt-6 scroll-mt-24 rounded-xl border border-line bg-ink-50/40 p-4">
          <summary className="cursor-pointer list-none text-lg font-semibold text-ink-900"><span className="mr-2 inline-block transition group-open:rotate-90">›</span>{g.name} <span className="text-ink-500">({g.tools.length})</span></summary>
          <p className="mt-1 text-sm text-ink-600">{g.note}</p>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{g.tools.map((x) => <ToolCard key={x.slug} t={x} />)}</ul>
        </details>
      ))}

      {areas.length > 0 && (
        <details key={'areas' + (t ? '-q' : '')} id="automations" open={!!t} className="group mt-6 scroll-mt-24 rounded-xl border border-line bg-ink-50/40 p-4">
          <summary className="cursor-pointer list-none text-lg font-semibold text-ink-900"><span className="mr-2 inline-block transition group-open:rotate-90">›</span>Automations by area of work <span className="text-ink-500">({areas.length} of 46 areas)</span></summary>
          <p className="mt-1 text-sm text-ink-600">1,160 ready-made automations in 46 areas. You can set one up and test it with your own data; some will be paid once plans go on sale.</p>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {areas.map((x) => (
              <li key={x.slug} className="rounded-xl border border-line bg-white p-4">
                <a href={ai4hLink(`/industries/${x.slug}`, x.slug)} target="_blank" rel="noopener" className="font-semibold text-ink-900 hover:underline">{x.name} ↗</a>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink-600">{x.examples.map((e) => <li key={e}>{e}</li>)}</ul>
                {NEXT_STEP[x.slug] && <Link href={NEXT_STEP[x.slug]!.href} className="mt-3 inline-flex w-fit rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100">{NEXT_STEP[x.slug]!.label} →</Link>}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm"><a href={ai4hLink('/industries', 'all-areas')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All 46 areas ↗</a> · <a href={ai4hLink('/automations', 'automations')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All 1,160 automations ↗</a></p>
        </details>
      )}

      {courses.length > 0 && (
        <details key={'courses' + (t ? '-q' : '')} id="courses" open={!!t} className="group mt-6 scroll-mt-24 rounded-xl border border-line bg-ink-50/40 p-4">
          <summary className="cursor-pointer list-none text-lg font-semibold text-ink-900"><span className="mr-2 inline-block transition group-open:rotate-90">›</span>135 short courses in 7 groups</summary>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((g) => (
              <li key={g.name} className="rounded-xl border border-line bg-white p-4">
                <p className="font-semibold text-ink-900">{g.name}</p>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink-600">{g.examples.map((e) => <li key={e}>{e}</li>)}</ul>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm"><a href={ai4hLink('/en/courses.html', 'courses')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All 135 courses ↗</a> · <a href={ai4hLink('/academy/learning-paths', 'learning-paths')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">Learning paths ↗</a> · <a href={ai4hLink('/developers', 'api')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">AI for Humanity API ↗</a></p>
        </details>
      )}
    </div>
  );
}
