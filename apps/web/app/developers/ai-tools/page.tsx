import Link from 'next/link';
import { ToolCard, Ai4hIntro } from '@/components/developers/AiToolsSection';
import { ai4hLink, TOOL_GROUPS, TOOL_COUNT, AUTOMATION_AREAS, COURSE_GROUPS } from '@/lib/ai4human';

export const metadata = {
  title: 'AI tools, automations and courses from AI for Humanity',
  description: `${TOOL_COUNT} AI tools for quotations, invoices, spreadsheets, PDFs and product pictures, automations by area of work and 135 short courses, from AI for Humanity.`,
  alternates: { canonical: '/developers/ai-tools' },
};

export default function AiTools() {
  return (
    <div className="container-page section">
      <p className="text-sm"><Link href="/developers" className="text-ink-500 hover:underline">Developers</Link> / AI tools</p>
      <h1 className="section-title mt-2">AI tools, automations and courses</h1>
      <Ai4hIntro />
      <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-2 text-sm">
        {TOOL_GROUPS.map((g) => <a key={g.key} href={`#${g.key}`} className="chip">{g.name}</a>)}
        <a href="#automations" className="chip">Automations</a>
        <a href="#courses" className="chip">Courses</a>
      </nav>

      {TOOL_GROUPS.map((g) => (
        <section key={g.key} id={g.key} className="mt-10 scroll-mt-24">
          <h2 className="text-xl font-semibold text-ink-900">{g.name} <span className="text-ink-500">({g.tools.length})</span></h2>
          <p className="mt-1 text-sm text-ink-600">{g.note}</p>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{g.tools.map((t) => <ToolCard key={t.slug} t={t} />)}</ul>
        </section>
      ))}
      <p className="mt-6 text-sm"><a href={ai4hLink('/ai-tools', 'all-tools')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All free tools on ai4human.in ↗</a></p>

      <section id="automations" className="mt-12 scroll-mt-24">
        <h2 className="text-xl font-semibold text-ink-900">Automations by area of work</h2>
        <p className="mt-1 text-sm text-ink-600">1,160 ready-made automations in 46 areas. These areas fit buying and selling best; you can set one up and test it with your own data.</p>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {AUTOMATION_AREAS.map((x) => (
            <li key={x.slug} className="card">
              <a href={ai4hLink(`/industries/${x.slug}`, x.slug)} target="_blank" rel="noopener" className="font-semibold text-ink-900 hover:underline">{x.name} ↗</a>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink-600">{x.examples.map((e) => <li key={e}>{e}</li>)}</ul>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm"><a href={ai4hLink('/industries', 'all-areas')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All 46 areas ↗</a> · <a href={ai4hLink('/automations', 'automations')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All automations ↗</a></p>
      </section>

      <section id="courses" className="mt-12 scroll-mt-24">
        <h2 className="text-xl font-semibold text-ink-900">135 short courses in 7 groups</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {COURSE_GROUPS.map((g) => (
            <li key={g.name} className="card">
              <p className="font-semibold text-ink-900">{g.name}</p>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink-600">{g.examples.map((e) => <li key={e}>{e}</li>)}</ul>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm"><a href={ai4hLink('/en/courses.html', 'courses')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">All 135 courses ↗</a> · <a href={ai4hLink('/academy/learning-paths', 'learning-paths')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">Learning paths ↗</a> · <a href={ai4hLink('/developers', 'api')} target="_blank" rel="noopener" className="font-semibold text-teal-700 hover:underline">AI for Humanity API ↗</a></p>
      </section>
    </div>
  );
}
