/**
 * Import taxes the buyer may pay on delivery, by country (24 Dec 2026, shown on product pages and at checkout for our own items).
 * Canada: CBSA collects GST/HST, duty and the courier's brokerage fee from the buyer on delivery above the low-value threshold;
 * we are not registered there, so checkout cannot collect them. Singapore: parcels of S$400 or less from overseas vendors that are
 * not GST-registered are not charged GST or duty on arrival (IRAS), so no notice is needed. US: no duty charged to the buyer.
 */
const NOTICES: Record<string, string> = {
  CA: 'Import taxes may be due on delivery: Canadian GST/HST, any duty and a courier handling fee can be charged by the courier when the parcel arrives. They are not included in this price.',
};
export function importNotice(country: string | null | undefined): string | null {
  return country ? NOTICES[country.toUpperCase()] ?? null : null;
}
