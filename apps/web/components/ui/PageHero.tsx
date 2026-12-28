import Link from 'next/link';
import type { FeatureStatus } from '@gacp/core';
import { StatusBadge } from '@/components/divisions/StatusBadge';

/** Compact navy page header used by the business, RFQ and AI tool pages. */
export function PageHero({ parent, title, lead, status, children }: { parent?: { href: string; label: string }; title: string; lead?: React.ReactNode; status?: FeatureStatus; children?: React.ReactNode }) {
  return (
    <section className="bg-ink-900 text-white">
      <div className="container-page py-6 md:py-12">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-teal-300">
          {parent && <><Link href={parent.href} className="hover:text-white">{parent.label}</Link><span aria-hidden="true" className="text-ink-500">/</span></>}
          {status && <StatusBadge status={status} dark />}
        </p>
        <h1 className="mt-2 max-w-3xl text-2xl md:mt-3 text-white md:text-4xl">{title}</h1>
        {lead && <p className="mt-2 max-w-3xl text-sm text-ink-200 md:mt-3 md:text-base">{lead}</p>}
        {children}
      </div>
    </section>
  );
}
