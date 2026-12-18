import Link from 'next/link';
import { PageHero } from '@/components/ui/PageHero';

export const metadata = {
  title: 'BuySense browser extension: compare prices while you shop',
  description: 'See other stores’ prices, cheaper alternatives, price history and total delivered cost while you shop on any website.',
  alternates: { canonical: '/extension' },
};
const STORES = ['Amazon (US, India, UK, Canada, Australia)', 'Walmart', 'Best Buy', 'Target', 'eBay', 'Flipkart', 'Etsy'];

export default function ExtensionPage() {
  return (
    <>
      {/* Honest status: the extension works (developer install) but is not in the browser stores until the owner's store accounts approve it. */}
      <PageHero status="beta" title="BuySense browser extension"
        lead="Shopping on any website? The BuySense panel shows similar products and their live prices, the recorded low and high, and a one-click Price Watch, without leaving the page." />
      <div className="container-page grid max-w-5xl gap-10 py-10 md:grid-cols-2">
        <section className="space-y-4 text-sm text-ink-700">
          <h2 className="text-lg">What it does</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><strong>Price comparison</strong>: similar products on BuySense with their lowest live price.</li>
            <li><strong>Alternatives</strong>: one click to cheaper matches.</li>
            <li><strong>Price history</strong>: the recorded low and high, and our “buy now or wait?” verdict.</li>
            <li><strong>Shipping and total cost</strong>: every store’s delivered total on the BuySense product page.</li>
            <li><strong>Not compared yet?</strong> The product goes to our product agents to research, and the panel shows when to expect the comparison (usually within 48 hours).</li>
            <li><strong>Price-drop alerts</strong>: start a Price Watch with the product and today’s price filled in.</li>
          </ul>
          <h2 className="text-lg">Works on</h2>
          <p>Any shopping website: the panel appears by itself on product pages, with extra-accurate reading on {STORES.join(', ')}. On any other page, click the extension and choose “Compare this page”. Chrome, Edge, Brave and other Chromium browsers.</p>
          <h2 className="text-lg">Privacy</h2>
          <p>Only on product pages (or when you click “Compare this page”) the extension sends the product name and the store’s country to BuySense. On other pages it sends nothing. No browsing history, no personal data, no cookies. It never changes the store’s prices or links. Switch the panel off in the extension’s popup any time. See our <Link className="link" href="/legal/privacy">privacy policy</Link>.</p>
        </section>
        <section className="card space-y-3 text-sm text-ink-700">
          <h2 className="text-lg">Install</h2>
          <p className="rounded-lg bg-amber-50 p-3 text-ink-800">Chrome Web Store, Edge and Firefox listings are awaiting store approval. Until then you can install it yourself in two minutes:</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><a className="link" href="/downloads/buysense-extension.zip" download>Download the extension (zip)</a> and unzip it.</li>
            <li>Open <code>chrome://extensions</code> (or <code>edge://extensions</code>).</li>
            <li>Turn on <strong>Developer mode</strong>, click <strong>Load unpacked</strong> and choose the unzipped folder.</li>
            <li>Open a product page on any shopping site and click the BuySense button at the bottom right.</li>
          </ol>
          <p>Prefer not to install anything? Use <Link className="link" href="/watch">Price Watch</Link> or <Link className="link" href="/search">search BuySense</Link>.</p>
        </section>
      </div>
    </>
  );
}
