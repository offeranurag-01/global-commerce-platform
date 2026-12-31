export type Requirement = { id: string; kind: 'tender' | 'request'; title: string; details?: string | null; quantity?: number | null; unit?: string | null; category: string | null; trade: string | null; country: string | null; closesAt: string; publishedOn: string | null; source: { name: string; licence: string } | null };
export type RequirementList = { total: number; matching: number; page: number; pages: number; countries: { code: string; count: number }[]; items: Requirement[] };
export const KIND_LABEL = { tender: 'Public tender', request: 'Private request, through BuySense' } as const;
export const KIND_BADGE = { tender: 'badge bg-teal-50 text-teal-800', request: 'badge bg-amber-100 text-amber-900' } as const;
export type Offer = { id: string; ref: string; kind: 'surplus' | 'capacity' | 'distributor'; title: string; details: string; quantity: string | null; country: string; seller: string; expiresAt: string };
export const closing = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
