import { WIDGETS } from '@gacp/core';
import { SITE_URL } from '@/lib/api';
import { PageHero } from '@/components/ui/PageHero';
import { WidgetBuilder } from '@/components/embed/WidgetBuilder';

export const metadata = {
  title: 'Free shopping and sourcing widgets for your website',
  description: 'Add free BuySense widgets to any website: price comparison, product comparison, product picks, a shopping budget calculator, a supplier quotation calculator, a sourcing assistant and Price Watch sign-up.',
  alternates: { canonical: '/widgets' },
};

export default function WidgetsPage() {
  return (
    <>
      <PageHero status="live" title="Free shopping and sourcing widgets for your website"
        lead="Give your readers live prices and honest comparisons. Two lines of HTML, no sign-up, no cost. Widgets show real offers we have checked and say when each price was last seen." />
      <div className="container-page py-10">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WIDGETS.map((w) => <li key={w.id} className="card"><h2 className="text-base">{w.name}</h2><p className="mt-1 text-sm text-ink-600">{w.about}</p></li>)}
          <li className="card"><h2 className="text-base">Price Watch sign-up</h2><p className="mt-1 text-sm text-ink-600">Visitors ask to be emailed when an offer matches their product, price, brand and country.</p></li>
        </ul>
        <section className="mt-12"><h2 className="section-title">Build your widget</h2><div className="mt-5"><WidgetBuilder site={SITE_URL} /></div></section>
        <section className="mt-12 max-w-3xl text-sm text-ink-700"><h2 className="text-lg">Rules</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>Widgets run in an iframe from {SITE_URL.replace('https://', '')}. They set no cookies on your site and load no trackers.</li>
            <li>Links open BuySense in a new tab. Some stores pay us a commission; that never changes the order of results, and every product page says so.</li>
            <li>Don’t change what a widget shows, and don’t present it as your own prices.</li>
            <li>Questions or a custom widget for your site: <a className="link" href="/legal/contact">contact us</a>.</li>
          </ul></section>
      </div>
    </>
  );
}
