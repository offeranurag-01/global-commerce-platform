import Link from 'next/link';
import { NEW_YEAR_COLLECTIONS, NEW_YEAR } from '@/lib/christmas';
import { breadcrumbLd, ldJson } from '@/lib/seo';
import { OwnProductsStrip } from '@/components/OwnProductsStrip';

export const metadata = {
  title: `New Year ${NEW_YEAR}: resolutions, organising and party ideas`,
  description: `Get ready for ${NEW_YEAR}: fitness gear for resolutions, home organisation, planners and New Year's Eve party ideas from approved sellers, prices checked.`,
  alternates: { canonical: '/new-year' },
};

export default function NewYear() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl md:text-4xl">New Year {NEW_YEAR}: start it well</h1>
      <p className="mt-3 max-w-3xl text-ink-600">Practical picks for the things people actually change in January: fitness, a tidier home, better planning, and a good night on December 31.</p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        {NEW_YEAR_COLLECTIONS.map((g) => <li key={g.slug}><Link href={`/new-year/${g.slug}`} className="card block h-full hover:border-teal-500"><h2 className="text-base">{g.title}</h2><p className="mt-1 text-sm text-ink-600">{g.description}</p></Link></li>)}
      </ul>
      <OwnProductsStrip title="New Year gifts in India: bonsai and terrariums" />
      <p className="mt-8 text-sm">Still shopping for Christmas? See the <Link href="/christmas" className="text-teal-700 underline">Christmas gift guide</Link>.</p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'New Year guide', path: '/new-year' }])) }} />
    </div>
  );
}
