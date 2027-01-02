import { AiPhoneLine } from '@/components/AiPhoneLine';
import type { Metadata, Viewport } from 'next';
import { BUSINESS, BUSINESS_ADDRESS } from '@/lib/business';
import localFont from 'next/font/local';
import { NewsletterForm } from '@/components/NewsletterForm';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import { SITE_URL, BRAND } from '@/lib/api';
import { SearchBox } from '@/components/SearchBox';
import { MarketSelector } from '@/components/MarketSelector';
import { ReferralCapture } from '@/components/ReferralCapture';
import { AnalyticsConsent } from '@/components/AnalyticsConsent';
import { CategoryBar } from '@/components/CategoryBar';
import { AccountLink } from '@/components/AccountLink';
import { ChromeSwitch } from '@/components/layout/ChromeSwitch';
import { MainNav, MobileMenu } from '@/components/layout/MainNav';
import { Icon } from '@/components/ui/Icon';
import { DIVISIONS } from '@gacp/core';
import { christmasActive, CHRISTMAS_YEAR } from '@/lib/christmas';

// Redesign 17 Dec 2026: Manrope headings, Inter text (owner brief). The logo wordmark is an outlined SVG, so it is unchanged.
// Fonts ship with the repo (latin variable woff2 from Fontsource, SIL OFL; licences in ./fonts). Builds used to fetch them from
// Google Fonts, and a failed fetch broke 4 of 10 Hostinger deploys on 21 Dec 2026.
const manrope = localFont({ src: './fonts/manrope-latin-wght-normal.woff2', weight: '200 800', variable: '--font-manrope', display: 'swap' });
const inter = localFont({ src: './fonts/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND}: compare smarter, buy with confidence`, template: `%s · ${BRAND}` },
  description: 'Compare products, prices and software across trusted sellers worldwide. Free shopping tools, honest recommendations, clear affiliate disclosure.',
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/favicon.svg', type: 'image/svg+xml' }], apple: '/apple-touch-icon.png' },
  manifest: '/site.webmanifest',
  openGraph: { type: 'website', siteName: BRAND, locale: 'en', images: [{ url: '/og-image-1200x630.png', width: 1200, height: 630, alt: `${BRAND}: compare smarter, buy with confidence` }] },
  twitter: { card: 'summary_large_image', images: ['/og-image-1200x630.png'] },
  // Network site-ownership tags (public values). Admitad/Mitgo, added 14 Dec 2026.
  // Search engine verification tags come from env so the owner can add them without a code change.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: {
      'mitgo-verification': process.env.MITGO_VERIFICATION ?? '659a8fb5-59fb-4f9a-9280-d83c2bd0728a',
      // Google AdSense site ownership (public publisher id, owner's account, 17 Dec 2026).
      // Verification only: no ad script is loaded, so no ads show anywhere on the site.
      'google-adsense-account': process.env.ADSENSE_ACCOUNT ?? 'ca-pub-7626800676408061',
      ...(process.env.BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } : {}),
    },
  },
};
export const viewport: Viewport = { themeColor: '#0B2033', width: 'device-width', initialScale: 1 };

const orgJsonLd = { '@context': 'https://schema.org', '@type': 'Organization', name: BRAND, legalName: BUSINESS.legalName, url: SITE_URL, logo: `${SITE_URL}/icon-512.png`,
  email: BUSINESS.email, telephone: BUSINESS.phone, taxID: BUSINESS.gstin,
  address: { '@type': 'PostalAddress', streetAddress: BUSINESS.address.street, addressLocality: BUSINESS.address.city, addressRegion: BUSINESS.address.region, postalCode: BUSINESS.address.postalCode, addressCountry: BUSINESS.address.country },
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: BUSINESS.email, telephone: BUSINESS.phone } };
const siteJsonLd = { '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND, url: SITE_URL, publisher: { '@type': 'Organization', name: BRAND } };

const MORE_LINKS = [
  { href: '/categories', label: 'All categories' }, { href: '/tools', label: 'Free shopping tools' }, { href: '/guides', label: 'Buying guides' },
  { href: '/watch', label: 'Price Watch' }, { href: '/extension', label: 'Browser extension' }, { href: '/widgets', label: 'Free widgets for websites' }, { href: '/requirements', label: 'Open buying requirements' }, { href: '/offers', label: 'Supplier offers' },
  { href: '/sell', label: 'Sell on BuySense' }, { href: '/rfq/new', label: 'Request a quotation' }, { href: '/account', label: 'My account' },
];

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="container-page flex h-16 items-center gap-3 lg:gap-6">
        <Link href="/" aria-label={`${BRAND} home`} className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/buysense-logo-light.svg" alt={BRAND} width={140} height={32} className="h-7 w-auto md:h-8" />
        </Link>
        <MainNav />
        <div className="ml-auto hidden min-w-0 flex-1 md:block md:max-w-md"><Suspense><SearchBox /></Suspense></div>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link href="/search" className="rounded-lg p-2 text-ink-700 hover:bg-ink-50 md:hidden" aria-label="Search"><Icon name="search" size={20} /></Link>
          <AccountLink />
          <div className="hidden sm:block"><MarketSelector /></div>
          <MobileMenu extra={MORE_LINKS} />
        </div>
      </div>
      <Suspense><CategoryBar /></Suspense>
    </header>
  );
}

/** One thin line above the header: the affiliate disclosure (always) and the seasonal guide while it runs. */
function UtilityBar() {
  return (
    <div className="bg-ink-950 text-[12px] text-ink-300">
      <div className="container-page flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5">
        <p><span className="sm:hidden">We may earn a commission; it never changes rankings. </span><span className="hidden sm:inline">We may earn a commission when you buy through links on {BRAND}. It never changes our rankings. </span><Link href="/legal/affiliate-disclosure" className="text-ink-100 underline underline-offset-2">How we make money</Link></p>
        {christmasActive()
          ? <Link href="/christmas" className="hidden font-medium text-teal-400 sm:inline hover:text-teal-300">Christmas gift guide {CHRISTMAS_YEAR} →</Link>
          // 24 Dec (owner's 1 Jan launch, "100 requirements"): after Christmas the top bar points businesses to the quote form.
          : <Link href="/rfq/new?utm_source=site&utm_medium=topbar&utm_campaign=launch-100" className="hidden font-medium text-teal-400 sm:inline hover:text-teal-300">Tell us one thing your business needs to buy. We search free →</Link>}
      </div>
    </div>
  );
}

function CheckoutHeader() {
  return (
    <header className="border-b border-line bg-white">
      <div className="container-page flex h-16 items-center justify-between">
        <Link href="/" aria-label={`${BRAND} home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/buysense-logo-light.svg" alt={BRAND} width={140} height={32} className="h-7 w-auto" />
        </Link>
        <p className="flex items-center gap-2 text-sm font-medium text-ink-600"><Icon name="lock" size={18} className="text-teal-700" />Secure checkout</p>
      </div>
    </header>
  );
}

function Footer() {
  const col = 'mb-3 text-xs font-semibold uppercase tracking-wider text-ink-400';
  return (
    <footer className="mt-20 bg-ink-950 text-ink-300">
      <div className="container-page grid gap-10 py-14 text-sm sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/buysense-logo-dark.svg" alt={BRAND} width={140} height={32} className="h-8 w-auto" />
          <p className="mt-3 max-w-xs text-ink-400">AI-powered shopping, price comparison and business purchasing. You always decide and pay.</p>
          <NewsletterForm />
        </div>
        <div><h2 className={col}>Shop</h2><ul className="space-y-2"><li><Link href="/categories" className="hover:text-white">Categories</Link></li><li><Link href="/assistant" className="hover:text-white">AI shopping assistant</Link></li><li><Link href="/tools" className="hover:text-white">Free tools</Link></li><li><Link href="/ai-tools" className="hover:text-white">Free AI tools for business</Link></li><li><Link href="/guides" className="hover:text-white">Buying guides</Link></li><li><Link href="/our-products" className="hover:text-white">Our bonsai &amp; terrariums (India)</Link></li><li><Link href="/refer" className="hover:text-white">Refer a friend</Link></li><li><Link href="/affiliates" className="hover:text-white">Earn as an affiliate</Link></li><li><Link href="/account" className="hover:text-white">My account</Link></li></ul></div>
        <div><h2 className={col}>{BRAND} divisions</h2><ul className="space-y-2">{DIVISIONS.map((d) => <li key={d.code}><Link href={d.code === 'shop' ? '/categories' : d.href} className="hover:text-white">{d.name}</Link></li>)}<li><Link href="/supplier" className="hover:text-white">Become a supplier</Link></li><li><Link href="/requirements" className="hover:text-white">Open buying requirements</Link></li><li><Link href="/pricing" className="hover:text-white">Pricing</Link></li><li><Link href="/partners/matestlab" className="hover:text-white">Testing services (Matestlab)</Link></li></ul></div>
        <div><h2 className={col}>Company</h2><ul className="space-y-2"><li><Link href="/legal/about" className="hover:text-white">About us</Link></li><li><Link href="/partners" className="hover:text-white">Partners</Link></li><li><Link href="/legal/contact" className="hover:text-white">Contact</Link></li><li><Link href="/legal/editorial-methodology" className="hover:text-white">How we rank</Link></li><li><Link href="/legal/responsible-ai" className="hover:text-white">Responsible AI</Link></li></ul></div>
        <div><h2 className={col}>Policies</h2><ul className="space-y-2"><li><Link href="/legal/privacy" className="hover:text-white">Privacy</Link></li><li><Link href="/legal/terms" className="hover:text-white">Terms</Link></li><li><Link href="/legal/shipping" className="hover:text-white">Shipping</Link></li><li><Link href="/legal/returns" className="hover:text-white">Returns and refunds</Link></li><li><Link href="/legal/affiliate-disclosure" className="hover:text-white">Affiliate disclosure</Link></li><li><Link href="/legal" className="hover:text-white">All policies</Link></li></ul></div>
      </div>
      <p className="border-t border-white/10 px-4 py-5 text-center text-xs text-ink-400">{BRAND} is operated by {BUSINESS.legalName}, {BUSINESS_ADDRESS}. GSTIN {BUSINESS.gstin}. <a href={`mailto:${BUSINESS.email}`} className="underline">{BUSINESS.email}</a> · <a href={`tel:${BUSINESS.phone.replace(/-/g, '')}`} className="underline">{BUSINESS.phone}</a> · <a href={BUSINESS.whatsappUrl} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp {BUSINESS.whatsapp}</a> · <AiPhoneLine /></p>
    </footer>
  );
}

function CheckoutFooter() {
  return (
    <footer className="mt-16 border-t border-line py-6 text-center text-xs text-ink-500">
      <p>{BRAND} · {BUSINESS.legalName} · <Link href="/legal/shipping" className="underline">Shipping</Link> · <Link href="/legal/returns" className="underline">Returns</Link> · <Link href="/legal/privacy" className="underline">Privacy</Link> · <a href={`mailto:${BUSINESS.email}`} className="underline">{BUSINESS.email}</a> · <a href={BUSINESS.whatsappUrl} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp {BUSINESS.whatsapp}</a></p>
    </footer>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${inter.variable}`}>
      <body className="flex min-h-screen flex-col font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-2 focus:bg-white">Skip to content</a>
        <ChromeSwitch full={<><UtilityBar /><Header /></>} minimal={<CheckoutHeader />} />
        <main id="main" className="flex-1">{children}</main>
        {/* Ask the AI shopping agent from any page (owner 17 Dec 2026: "interact more users"). Not on checkout or the assistant itself. */}
        <ChromeSwitch hideOn={['/checkout', '/assistant', '/admin', '/rfq/new']} full={
          <Link href="/assistant" className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-ink-900 px-4 py-3 text-sm font-semibold text-white shadow-hero ring-1 ring-white/10 hover:bg-ink-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2">
            <Icon name="sparkle" size={18} className="text-teal-400" />Ask AI
          </Link>} />
        <ReferralCapture />
        <ChromeSwitch hideOn={[]} full={<AnalyticsConsent />} />
        <ChromeSwitch full={<Footer />} minimal={<CheckoutFooter />} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }} />
      </body>
    </html>
  );
}
