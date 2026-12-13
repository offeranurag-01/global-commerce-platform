/**
 * Module activation switches (spec S29). Each defaults to OFF so nothing
 * commercial or outward-facing starts without explicit configuration.
 */
export const MODULE_FLAGS = [
  'AFFILIATE_ENABLED',
  'DROPSHIPPING_ENABLED',
  'DIGITAL_SALES_ENABLED',
  'PAYPAL_LIVE_ENABLED',
  'BILLDESK_ENABLED',
  'SOCIAL_PUBLISHING_ENABLED',
  'EMAIL_MARKETING_ENABLED',
  'PAID_ADVERTISING_ENABLED',
  'AUTOMATIC_SUPPLIER_ORDERING_ENABLED',
  'AUTOMATIC_APPLICATIONS_ENABLED',
] as const;
export type ModuleFlag = (typeof MODULE_FLAGS)[number];
export type Flags = Record<ModuleFlag, boolean>;

export function parseBool(v: string | undefined): boolean {
  return v != null && ['1', 'true', 'yes', 'on'].includes(v.trim().toLowerCase());
}

export function flagsFromEnv(env: Record<string, string | undefined> = process.env): Flags {
  const out = {} as Flags;
  for (const f of MODULE_FLAGS) out[f] = parseBool(env[f]);
  return out;
}

/**
 * S7.6 + S14.5: direct sales may only activate once every precondition holds.
 * Returns the list of unmet conditions (empty = allowed).
 */
export interface DirectSaleGateInput {
  flags: Flags;
  paymentConfigured: boolean;
  supplierOrderingVerified: boolean;
  deliveryCostKnown: boolean;
  returnResponsibilityEstablished: boolean;
  taxRequirementsAddressed: boolean;
  fundingLimitsConfigured: boolean;
  profitabilityPositive: boolean;
  countryDirectSalesEnabled: boolean;
}

export function directSaleBlockers(i: DirectSaleGateInput): string[] {
  const b: string[] = [];
  if (!i.flags.DROPSHIPPING_ENABLED) b.push('DROPSHIPPING_ENABLED is off');
  if (!i.paymentConfigured) b.push('payment capability not configured');
  if (!i.supplierOrderingVerified) b.push('supplier ordering not verified');
  if (!i.deliveryCostKnown) b.push('delivery cost unknown');
  if (!i.returnResponsibilityEstablished) b.push('return responsibility not established');
  if (!i.taxRequirementsAddressed) b.push('commercial/tax requirements not addressed');
  if (!i.fundingLimitsConfigured) b.push('funding limits not configured');
  if (!i.profitabilityPositive) b.push('product profitability not positive');
  if (!i.countryDirectSalesEnabled) b.push('direct sales not enabled for this country');
  return b;
}

/** Paid advertising guard (S17, HR.6): budget defaults to zero. */
export function allowedAdSpend(flags: Flags, ownerApprovedBudget: number, spentSoFar: number): number {
  if (!flags.PAID_ADVERTISING_ENABLED) return 0;
  return Math.max(0, ownerApprovedBudget - spentSoFar);
}
