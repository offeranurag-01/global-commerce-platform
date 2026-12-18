import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';

/** Homepage / RFQ band announcing Matestlab as BuySense's testing services partner (agreed 18 Dec 2026). */
export function MatestBand({ compact = false }: { compact?: boolean }) {
  if (compact) return (
    <div className="panel">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/partners/matestlab-logo.png" alt="Matestlab" width={150} height={42} className="h-8 w-auto" />
      <h2 className="mt-3 text-base">Need product or material testing?</h2>
      <p className="mt-1 text-sm text-ink-600">Our testing partner Matestlab covers materials testing, product testing, failure analysis and custom research.</p>
      <Link href="/partners/matestlab" className="btn-ghost mt-3">Testing services<Icon name="arrow" size={16} /></Link>
    </div>
  );
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card md:grid md:grid-cols-[300px_1fr]">
      <div className="flex flex-col items-center justify-center gap-3 bg-mist p-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/partners/matestlab-logo.png" alt="Matestlab" width={220} height={62} className="h-12 w-auto" />
        <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">Testing services partner</span>
      </div>
      <div className="p-6 md:p-8">
        <h2 className="text-2xl">Material and product testing, now through BuySense</h2>
        <p className="mt-2 text-ink-600">Matestlab Inc. (USA) is our partner for testing services: materials testing, product testing, failure analysis and custom research, to ASTM, ISO, MIL, DIN and OECD standards, through a network of 2,200+ accredited partner labs.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/partners/matestlab#quote" className="btn-primary">Request a testing quote<Icon name="arrow" size={16} /></Link>
          <Link href="/partners/matestlab" className="btn-ghost">See all services</Link>
        </div>
      </div>
    </div>
  );
}
