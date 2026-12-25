/**
 * Quantity units for business requests (25 Dec 2026). A trade buyer asks for kg, tonnes or metres as often as pieces; without
 * the unit, "600" reaches suppliers as 600 units. The unit is written into the request text, so every email, the supplier
 * portal and the Admin page show it. Pieces are the default and add nothing.
 */
export const REQUEST_UNITS = ['pieces', 'kg', 'tonnes', 'litres', 'metres', 'square metres', 'pairs', 'sets', 'cartons', 'containers'] as const;
export type RequestUnit = (typeof REQUEST_UNITS)[number];

const UNIT_NOTE = new RegExp(`\\(quantity in (${REQUEST_UNITS.join('|')})\\)$`);

export const withUnit = (product: string, unit?: RequestUnit | null): string => (unit && unit !== 'pieces' ? `${product} (quantity in ${unit})` : product);

/** The unit written in a request's text, or null when the request is in pieces (or older than this field). */
export const unitOf = (requestText: string): RequestUnit | null => (UNIT_NOTE.exec(requestText)?.[1] as RequestUnit | undefined) ?? null;

/** "neem powder: 600 kg", or "office chairs: 40 units" when no unit was given. */
export function requestLine(requestText: string, quantity: number | null | undefined, maxLen = 120): string {
  const unit = unitOf(requestText);
  return `${requestText.replace(UNIT_NOTE, '').trim().slice(0, maxLen)}: ${quantity ?? '?'} ${unit ?? 'units'}`;
}
