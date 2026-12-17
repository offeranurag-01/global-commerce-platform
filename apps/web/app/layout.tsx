import type { Metadata, Viewport } from 'next';
import { BUSINESS, BUSINESS_ADDRESS } from '@/lib/business';
import { Sora, Inter } from 'next/font/google';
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
import { DivisionBar } from '@/components/divisions/DivisionBar';
import { DIVISIONS } from '@gacp/core';
import { christmasActive, CHRISTMAS_YEAR, newYearActive, NEW_YEAR } from '@/lib/christmas';

const sora = Sora({ subsets: ['latin'], weight: ['600'], variable: '--font-sora', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sora.variable} ${inter.variable}`}>
      <body className="font-sans min-h-screen flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:p-2 focus:bg-white">Skip to content</a>
        <DivisionBar />
        <header className="border-b border-ink-100 bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
            <Link href="/" aria-label={`${BRAND} home`} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/buysense-logo-light.svg" alt={BRAND} width={140} height={32} className="h-8 w-auto" />
            </Link>
            <div className="order-3 w-full md:order-none md:flex-1"><Suspense><SearchBox /></Suspense></div>
            <nav className="flex items-center gap-3 whitespace-nowrap text-sm font-medium md:gap-4" aria-label="Main">
              <Link href="/categories" className="hover:text-teal-700">Categories</Link>
              <Link href="/tools" className="hover:text-teal-700">Free tools</Link>
              <Link href="/guides" className="hover:text-teal-700">Guides</Link>
              <Link href="/assistant" className="hover:text-teal-700">AI assistant</Link>
              <Link href="/sell" className="hidden hover:text-teal-700 lg:inline">Sell</Link>
              <AccountLink />
              <MarketSelector />
            </nav>
          </div>
          <Suspense><CategoryBar /></Suspense>
          {christmasActive() ? (
            <p className="bg-teal-700 py-1.5 text-center text-sm text-white">
              <Link href="/christmas" className="underline-offset-2 hover:underline">Christmas gift guide {CHRISTMAS_YEAR}: ideas by budget, plus digital gifts that arrive instantly →</Link>
            </p>
          ) : newYearActive() && (
            <p className="bg-teal-700 py-1.5 text-center text-sm text-white">
              <Link href="/new-year" className="underline-offset-2 hover:underline">New Year {NEW_YEAR}: fitness, organising and planning picks →</Link>
            </p>
          )}
          <p className="bg-ink-50 py-1.5 text-center text-xs text-ink-500">
            We may earn a commission when you buy through links on {BRAND}. It never changes our rankings. <Link href="/legal/affiliate-disclosure" className="underline">How we make money</Link>
          </p>
        </header>
        <main id="main" className="flex-1">{children}</main>
        {/* Ask the AI shopping agent from any page (owner 17 Dec 2026: "interact more users"). */}
        <Link href="/assistant" className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
          Ask AI
        </Link>
        <ReferralCapture />
        <AnalyticsConsent />
        <footer className="mt-16 bg-ink-900 text-ink-200">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 md:grid-cols-5 text-sm">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/buysense-logo-dark.svg" alt={BRAND} width={140} height={32} className="h-8 w-auto" />
              <p className="mt-3 text-ink-300">Compare smarter. Buy with confidence.</p>
              <NewsletterForm />
            </div>
            <div><h2 className="mb-2 text-white text-sm">Shop</h2><ul className="space-y-1"><li><Link href="/categories">Categories</Link></li><li><Link href="/tools">Free tools</Link></li><li><Link href="/guides">Buying guides</Link></li><li><Link href="/assistant">AI assistant</Link></li><li><Link href="/our-products">Our bonsai &amp; terrariums (India)</Link></li><li><Link href="/refer">Refer a friend</Link></li><li><Link href="/account">My account</Link></li><li><Link href="/sell">Sell on {BRAND}</Link></li></ul></div>
            <div><h2 className="mb-2 text-white text-sm">{BRAND} divisions</h2><ul className="space-y-1">{DIVISIONS.map((d) => <li key={d.code}><Link href={d.code === 'shop' ? '/categories' : d.href}>{d.name}</Link></li>)}</ul></div>
            <div><h2 className="mb-2 text-white text-sm">Company</h2><ul className="space-y-1"><li><Link href="/legal/about">About us</Link></li><li><Link href="/legal/contact">Contact</Link></li><li><Link href="/legal/editorial-methodology">How we rank</Link></li><li><Link href="/legal/responsible-ai">Responsible AI</Link></li></ul></div>
            <div><h2 className="mb-2 text-white text-sm">Policies</h2><ul className="space-y-1"><li><Link href="/legal/privacy">Privacy</Link></li><li><Link href="/legal/terms">Terms</Link></li><li><Link href="/legal/affiliate-disclosure">Affiliate disclosure</Link></li><li><Link href="/legal">All policies</Link></li></ul></div>
          </div>
          <p className="border-t border-ink-800 px-4 py-4 text-center text-xs text-ink-300">{BRAND} is operated by {BUSINESS.legalName}, {BUSINESS_ADDRESS}. GSTIN {BUSINESS.gstin}. <a href={`mailto:${BUSINESS.email}`} className="underline">{BUSINESS.email}</a> · <a href={`tel:${BUSINESS.phone.replace(/-/g, '')}`} className="underline">{BUSINESS.phone}</a></p>
        </footer>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }} />
      </body>
    </html>
  );
}
