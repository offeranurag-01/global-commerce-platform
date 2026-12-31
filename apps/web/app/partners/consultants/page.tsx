import { PageHero } from '@/components/ui/PageHero';
import { Icon } from '@/components/ui/Icon';
import { ConsultantForm, ConsultantRequirementForm } from '@/components/divisions/ConsultantForm';
import { consultantTermsText } from '@gacp/core';

export const metadata = { title: 'Sales and import consultants: earn on your clients\' sourcing', description: 'Send your clients\' import and purchase needs to BuySense. We start searching right away and send what we have found within 24-48 hours; quotes follow as suppliers reply. You earn a share of our fee, agreed with you deal by deal.', alternates: { canonical: '/partners/consultants' } };

export default function Consultants() {
  const t = consultantTermsText();
  return (
    <>
      <PageHero parent={{ href: '/partners', label: 'Partners' }} title="For sales and import consultants" lead={`Send us your clients' import or purchase needs, any product or service, from any country. We start searching right away and send what we've found within 24-48 hours; quotes follow as suppliers reply. You earn a share of our fee on completed deals, agreed with you in writing deal by deal.`} />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          <ConsultantForm />
          <ConsultantRequirementForm />
          <section id="terms" className="card">
            <h2 className="text-lg">{t.title}</h2>
            <p className="text-xs text-ink-500">Version {t.version}</p>
            {t.sections.map((s) => (
              <div key={s.heading} className="mt-4"><h3 className="text-base">{s.heading}</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-700">{s.body.map((b) => <li key={b}>{b}</li>)}</ul></div>
            ))}
          </section>
        </div>
        <aside className="space-y-3 text-sm text-ink-700">
          <a href="/partners/results" className="btn-ghost">Already a partner? See your results</a>
          {[['Free to join', 'No fees, targets or exclusivity.'], ['Any product or service', 'Raw materials, packaging, equipment, food ingredients, testing, software and more.'], ['A share agreed per deal', 'Agreed with you in writing before the deal closes. Your client never pays more because of you.'], ['Your own link', 'Every request sent with your code is counted for you.'], ['No RFQ needed', 'Just describe the requirement below; we work out the details with you.']].map(([h, x]) => (
            <div key={h} className="panel flex gap-3"><Icon name="check" size={18} className="mt-0.5 text-teal-700" /><span><strong className="block text-ink-900">{h}</strong>{x}</span></div>
          ))}
        </aside>
      </div>
    </>
  );
}
