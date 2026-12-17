import type { QuoteComparison } from '@gacp/core';

/** CSV of the comparison, in rank order. Values are quoted; cells that start with = + - @ are prefixed so spreadsheets don't run them. */
export function comparisonCsv(res: QuoteComparison): string {
  const cell = (v: unknown) => { let t = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  const head = ['Rank', 'Best', 'Supplier', 'Currency', 'Unit price', 'Quantity', 'Shipping', 'Tax', 'Other charges', 'Total', 'Per unit', 'Delivery days', 'Meets deadline', 'Warranty months', 'Payment terms', 'Valid until', 'Notes'];
  const rows = [...res.quotes].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).map((q) => [q.rank ?? '', q.index === res.bestIndex ? 'yes' : '', q.supplier, q.currency, q.unitPrice, q.quantity, q.shipping, q.tax, q.otherFees,
    q.total, q.perUnit, q.deliveryDays, q.meetsDeadline == null ? '' : q.meetsDeadline ? 'yes' : 'no', q.warrantyMonths, q.paymentTerms, (q as { validUntil?: string | null }).validUntil, (q as { notes?: string | null }).notes]);
  const foot = [[], ['Total = unit price x quantity + shipping + tax + other charges. Blank = not stated in the quote (counted as 0). Read by AI from the quotes: check against the originals.'], ...res.reasons.map((r) => [r]), ...res.warnings.map((w) => ['Warning: ' + w])];
  return [head, ...rows, ...foot].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
