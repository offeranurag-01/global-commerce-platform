import Link from 'next/link';
import { ai4hLink, toolPath, NEXT_STEP, MAIN_ACTIONS, TOP_TOOLS, TOOL_COUNT, type Ai4hTool } from '@/lib/ai4human';

/** One tool: name, what it does, "Open tool" (ai4human.in) and, where one fits, the BuySense next step (owner 30 Dec, D). */
export function ToolCard({ t }: { t: Ai4hTool }) {
  const next = NEXT_STEP[t.slug];
  return (
    <li className="flex flex-col rounded-xl border border-line bg-white p-4">
      <a href={ai4hLink(toolPath(t), t.slug)} target="_blank" rel="noopener" className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-ink-900">{t.name}</span>
        <span className="shrink-0 text-sm font-semibold text-teal-700">Open tool ↗</span>
      </a>
      {t.text && <p className="mt-1 text-sm text-ink-600">{t.text}</p>}
      {next && <Link href={next.href} className="mt-3 inline-flex w-fit items-center rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100">{next.label} →</Link>}
    </li>
  );
}

/** Heading, short introduction and the three BuySense buttons (owner 30 Dec, A and B). */
export function AiToolsHero({ as = 'h2' }: { as?: 'h1' | 'h2' }) {
  const H = as;
  return (
    <div>
      <H className="section-title" id="ai-tools">Free AI Tools for Buyers, Suppliers &amp; Businesses</H>
      <p className="section-lead">Create quotations, process invoices, manage spreadsheets, translate documents and automate everyday business tasks.</p>
      <p className="mt-2 text-sm text-ink-600">Powered by AI for Humanity, a company of BuySense&apos;s founder. Free tools: 100 runs a month each. Some automations will be paid once its plans go on sale.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {MAIN_ACTIONS.map((a, i) => <Link key={a.label} href={a.href} className={i === 0 ? 'btn-primary btn-lg' : 'btn-ghost btn-lg'}>{a.label}</Link>)}
      </div>
    </div>
  );
}

/** The developers page block: hero, the best tools as cards, link to the full page. */
export function AiToolsSection() {
  return (
    <section aria-labelledby="ai-tools">
      <AiToolsHero />
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{TOP_TOOLS.map((t) => <ToolCard key={t.slug} t={t} />)}</ul>
      <p className="mt-4"><Link href="/ai-tools" className="btn-ghost">See all {TOOL_COUNT} tools, automations and courses</Link></p>
    </section>
  );
}

/** Small band for the homepage and the buyer and supplier dashboards (owner 30 Dec, F). */
export function AiToolsBanner({ from }: { from: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold text-ink-900">Free AI tools for your business</p>
        <p className="text-sm text-ink-600">Quotations, invoices, spreadsheets, translations and product pictures: {TOOL_COUNT} tools, free to use.</p>
      </div>
      <Link href={`/ai-tools?utm_source=${from}&utm_campaign=ai-tools-banner`} className="btn-primary shrink-0">Free AI tools</Link>
    </div>
  );
}
