import Link from 'next/link';
import { PageHero } from '@/components/ui/PageHero';
import { Icon } from '@/components/ui/Icon';
import { PARTNERS } from '@/lib/partners';

export const metadata = { title: 'BuySense partners', description: 'Companies that work with BuySense to serve buyers, starting with Matestlab for material and product testing.', alternates: { canonical: '/partners' } };

export default function Partners() {
  return (
    <>
      <PageHero title="Our partners" lead="Companies that have agreed to work with BuySense to serve buyers. Each partner is listed only with its permission." />
      <div className="container-page py-10">
        <ul className="grid gap-4 md:grid-cols-2">
          {PARTNERS.map((p) => (
            <li key={p.slug}>
              <Link href={`/partners/${p.slug}`} className="card-link flex h-full flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.logo} alt={p.short} width={180} height={50} className="h-10 w-auto self-start" />
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-teal-700">{p.tagline}</p>
                <p className="mt-1 flex-1 text-sm text-ink-600">{p.services.map((s) => s.title).join(', ')}.</p>
                <p className="mt-3 flex items-center gap-1 text-sm font-medium text-teal-700">See services<Icon name="arrow" size={16} /></p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
