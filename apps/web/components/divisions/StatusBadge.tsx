import { STATUS_LABEL, type FeatureStatus } from '@gacp/core';

const STYLE: Record<FeatureStatus, string> = {
  live: 'bg-teal-50 text-teal-800 ring-teal-700/20',
  beta: 'bg-amber-100 text-ink-800 ring-amber-600/25',
  early_access: 'bg-ink-50 text-ink-600 ring-ink-300/60',
  in_development: 'bg-white text-ink-500 ring-ink-200',
};
const DOT: Record<FeatureStatus, string> = { live: 'bg-teal-500', beta: 'bg-amber-500', early_access: 'bg-ink-400', in_development: 'bg-ink-300' };
/** Honest status on every division feature: Live, Early access (sign-up only, nothing charged) or In development.
 * Owner 24 Dec 2026 ("remove beta it is not looking good"): working features in beta show as Live; nothing that does not work is labelled Live. */
export function StatusBadge({ status: raw, dark = false }: { status: FeatureStatus; dark?: boolean }) {
  const status: FeatureStatus = raw === 'beta' ? 'live' : raw;
  return (
    <span className={`badge ring-1 ring-inset ${dark ? 'bg-white/10 text-white ring-white/20' : STYLE[status]}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT[status]}`} />{STATUS_LABEL[status]}
    </span>
  );
}
