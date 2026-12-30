import Link from 'next/link';
import { ai4hLink, toolPath, TOP_TOOLS, TOOL_COUNT, COURSE_GROUPS, AUTOMATION_AREAS, type Ai4hTool } from '@/lib/ai4human';

/** One tool as a card: name, what it does, "Open tool". Shared by /developers and /developers/ai-tools. */
export function ToolCard({ t }: { t: Ai4hTool }) {
  return (
    <li className="flex flex-col rounded-xl border border-line bg-white p-4">
      <a href={ai4hLink(toolPath(t), t.slug)} target="_blank" rel="noopener" className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-ink-900">{t.name}</span>
        <span className="shrink-0 text-sm font-semibold text-teal-700">Open tool ↗</span>
      </a>
      {t.text && <p className="mt-1 text-sm text-ink-600">{t.text}</p>}
    </li>
  );
}

export function Ai4hIntro() {
  return (
    <p className="section-lead text-sm">AI for Humanity is a company of BuySense&apos;s founder. Its tools and courses help with the work around buying and selling: quotations, invoices, spreadsheets, documents and product pictures. The links open ai4human.in. Its paid plans are not on sale yet, so nothing there can be charged now.</p>
  );
}

/** Owner 30 Dec 2026: show on our page what AI for Humanity offers, so visitors don't have to search for it. */
export function AiToolsSection() {
  return (
    <section aria-labelledby="ai-tools">
      <p className="eyebrow">From AI for Humanity</p>
      <h2 id="ai-tools" className="section-title mt-1">AI tools and learning</h2>
      <Ai4hIntro />
      <h3 className="mt-6 text-base font-semibold text-ink-900">Tools for buyers and suppliers</h3>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{TOP_TOOLS.map((t) => <ToolCard key={t.slug} t={t} />)}</ul>
      <p className="mt-4"><Link href="/developers/ai-tools" className="btn-ghost">See all {TOOL_COUNT} tools, automations and courses</Link></p>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-base font-semibold text-ink-900">Automations by area of work</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {AUTOMATION_AREAS.slice(0, 4).map((x) => <li key={x.slug}><a href={ai4hLink(`/industries/${x.slug}`, x.slug)} target="_blank" rel="noopener" className="font-medium text-teal-700 hover:underline">{x.name}</a> <span className="text-ink-600">e.g. {x.examples.slice(0, 2).join(', ')}</span></li>)}
          </ul>
        </div>
        <div>
          <h3 className="text-base font-semibold text-ink-900">135 short courses</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {COURSE_GROUPS.slice(0, 4).map((g) => <li key={g.name}><span className="font-medium text-ink-900">{g.name}</span> <span className="text-ink-600">e.g. {g.examples.slice(0, 2).join(', ')}</span></li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
