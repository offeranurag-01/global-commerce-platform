import Link from 'next/link';
import { RfqForm } from '@/components/divisions/RfqForm';
import { Icon } from '@/components/ui/Icon';
import { MATEST_DT, MATEST_INDUSTRIES, MATEST_NDT, MATEST_GROUPS, MATEST_TECHNIQUES, MATEST_TURNAROUND, partnerBySlug } from '@/lib/partners';

const P = partnerBySlug('matestlab')!;

export const metadata = {
  title: 'Matestlab: material and product testing partner',
  description: 'BuySense partners with Matestlab Inc. (USA) for testing services: materials testing, product testing, failure analysis and custom research to ASTM, ISO, MIL, DIN and OECD standards. Request a testing quote.',
  alternates: { canonical: '/partners/matestlab' },
  openGraph: { images: ['/partners/matestlab-buysense-partner.png'] },
};

export default function MatestlabPartner() {
  return (
    <>
      <section className="bg-ink-900 text-white">
        <div className="container-page py-10 md:py-14">
          <p className="text-sm font-medium text-teal-300"><Link href="/partners" className="hover:text-white">Partners</Link><span aria-hidden="true" className="mx-2 text-ink-500">/</span>{P.tagline}</p>
          <div className="mt-5 inline-flex items-center gap-5 rounded-2xl bg-white px-6 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={P.logo} alt="Matestlab" width={200} height={56} className="h-10 w-auto md:h-12" />
            <span className="text-2xl text-ink-300" aria-hidden="true">×</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/buysense-logo-light.svg" alt="BuySense" width={160} height={32} className="h-8 w-auto md:h-9" />
          </div>
          <h1 className="mt-6 max-w-3xl text-3xl text-white md:text-4xl">Material and product testing, now through BuySense</h1>
          <p className="mt-3 max-w-3xl text-ink-200">{P.name} ({P.location}) is our partner for testing services. {P.intro}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="#quote" className="btn-primary">Request a testing quote<Icon name="arrow" size={16} /></a>
            <a href={P.website} target="_blank" rel="noopener" className="btn border border-white/30 text-white hover:bg-white/10">matestlabs.com<Icon name="external" size={16} /></a>
          </div>
        </div>
      </section>

      <section className="container-page py-10">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {P.facts.map((f) => <li key={f.value} className="card"><p className="font-display text-3xl font-bold text-teal-700">{f.value}</p><p className="mt-1 text-sm text-ink-600">{f.label}</p></li>)}
        </ul>
        <p className="mt-2 text-xs text-ink-500">Figures as published by Matestlab.</p>

        <h2 className="mt-12 text-2xl">Main test groups</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MATEST_GROUPS.map((x) => <li key={x} className="flex gap-2 rounded-xl border border-line bg-white p-4 font-semibold text-ink-900"><Icon name="check" size={16} className="mt-1 shrink-0 text-teal-700" />{x}</li>)}
        </ul>
        <p className="mt-2 text-sm text-ink-600">Other tests are available on request: send the part or material and what you need to know.</p>

        <h2 className="mt-12 text-2xl">Testing services</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {P.services.map((s, i) => (
            <div key={s.title} className="card">
              <p className="text-xs font-semibold text-teal-700">0{i + 1}</p>
              <h3 className="mt-1 text-lg">{s.title}</h3>
              <p className="mt-1 text-sm text-ink-600">{s.text}</p>
              <ul className="mt-3 space-y-1.5 text-sm text-ink-700">{s.items.map((x) => <li key={x} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-teal-700" />{x}</li>)}</ul>
            </div>
          ))}
        </div>

        <h2 className="mt-12 text-2xl">Advanced testing techniques</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MATEST_TECHNIQUES.map(([k, v]) => <li key={k} className="rounded-xl border border-line bg-white p-4"><p className="font-display font-bold text-ink-900">{k}</p><p className="mt-1 text-sm text-ink-600">{v}</p></li>)}
        </ul>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="panel"><h2 className="text-lg">Destructive testing</h2><ul className="mt-3 space-y-1.5 text-sm text-ink-700">{MATEST_DT.map((x) => <li key={x} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-teal-700" />{x}</li>)}</ul></div>
          <div className="panel"><h2 className="text-lg">Non-destructive testing</h2><ul className="mt-3 space-y-1.5 text-sm text-ink-700">{MATEST_NDT.map((x) => <li key={x} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-teal-700" />{x}</li>)}</ul></div>
        </div>

        <h2 className="mt-12 text-2xl">Industries served</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {MATEST_INDUSTRIES.map(([k, v]) => <li key={k} className="rounded-xl border border-line bg-white p-4"><p className="font-semibold text-ink-900">{k}</p><p className="mt-1 text-sm text-ink-600">{v}</p></li>)}
        </ul>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl">How it works</h2>
            <ol className="mt-4 space-y-4">
              {[
                ['Share your requirement', 'Tell us the material or product, the test or standard, and how many samples, using the form below.'],
                ['Expert scoping', 'A Matestlab materials scientist (Master’s or Doctorate level) is your single point of contact: scoping, accredited lab selection, logistics and final report review. Free scientific consultation is included.'],
                ['Ship your samples', 'Send specimens, coupons or products to Matestlab in Claymont, Delaware. Intake and chain-of-custody documentation are handled for you.'],
                ['Receive your report', 'A detailed, structured test report to your inbox, with expert consultation after delivery.'],
              ].map(([t, x], i) => <li key={t} className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white">{i + 1}</span><span><strong className="block text-ink-900">{t}</strong><span className="text-sm text-ink-600">{x}</span></span></li>)}
            </ol>
          </div>
          <div>
            <h2 className="text-2xl">Turnaround and confidentiality</h2>
            <ul className="mt-4 grid grid-cols-3 gap-3">{MATEST_TURNAROUND.map(([v, l]) => <li key={l} className="card text-center"><p className="font-display text-xl font-bold text-teal-700">{v}</p><p className="mt-1 text-xs text-ink-600">{l}</p></li>)}</ul>
            <p className="mt-2 text-xs text-ink-500">Typical times. Actual timelines depend on the material, the test and sample preparation.</p>
            <ul className="mt-4 space-y-2 text-sm text-ink-700">
              <li className="flex gap-2"><Icon name="shield" size={18} className="shrink-0 text-teal-700" />Mutual non-disclosure agreements with clients and partner laboratories protect your IP and data.</li>
              <li className="flex gap-2"><Icon name="lock" size={18} className="shrink-0 text-teal-700" />Chain-of-custody discipline where applicable.</li>
              <li className="flex gap-2"><Icon name="clock" size={18} className="shrink-0 text-teal-700" />Support 8 AM – 6 PM US Eastern time.</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="quote" className="band scroll-mt-20">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[1fr_340px]">
          <div>
            <h2 className="text-2xl">Request a testing quote</h2>
            <p className="mt-2 mb-5 max-w-2xl text-ink-600">Posted through BuySense RFQ. Use <strong>Quantity</strong> for the number of samples and <strong>max price per unit</strong> for your budget per sample (a rough figure is fine). Add the material, test and standard under More details.</p>
            <RfqForm defaultProduct="Testing service (Matestlab): " defaultDetails={'Material / product:\nTest(s) or standard (e.g. ASTM D638):\nPurpose (R&D, QC, failure analysis, certification):\n'} />
          </div>
          <aside className="space-y-4">
            <div className="card">
              <h3 className="text-base">About the partnership</h3>
              <p className="mt-1 text-sm text-ink-600">{'BuySense'} brings buyers’ testing requirements to Matestlab. Matestlab scopes, quotes and performs the work with its accredited partner labs and issues the report. BuySense never accepts a quote or pays on your behalf.</p>
            </div>
            <div className="card">
              <h3 className="text-base">Also for suppliers</h3>
              <p className="mt-1 text-sm text-ink-600">Selling on BuySense and need test reports for your products? Request a quote above.</p>
              <Link href="/supplier" className="link mt-2 inline-block text-sm">Become a supplier</Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
