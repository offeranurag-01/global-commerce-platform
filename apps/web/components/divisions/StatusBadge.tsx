import { STATUS_LABEL, type FeatureStatus } from '@gacp/core';

const STYLE: Record<FeatureStatus, string> = {
  live: 'bg-teal-50 text-teal-700', beta: 'bg-amber-50 text-ink-800', early_access: 'bg-ink-50 text-ink-600', in_development: 'bg-ink-50 text-ink-500',
};
/** Honest status on every division feature: Live, Beta, Early access (sign-up only, nothing charged) or In development. */
export function StatusBadge({ status }: { status: FeatureStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}
