/**
 * Pricing & margin engine (spec S10).
 *
 * Margin vs markup (S10.6):
 *   margin  = contribution / selling price
 *   markup  = (selling price - cost) / cost
 * They are different numbers and must never be substituted for each other.
 *
 * Minimum selling price (S10.4):
 *   price = fixedPerOrderCosts / (1 - variableFeeRate - targetContributionMargin)
 *
 * Fixed costs are absolute amounts per order (supplier cost, shipping, packaging,
 * fixed gateway fee, duties, fixed allowances). Variable rates are fractions of
 * the selling price (gateway %, FX %, return/replacement provision %, risk
 * reserve %, acquisition/marketing %). An item must be listed in exactly one of
 * the two groups so nothing is double-counted (S10.5).
 */

export interface FixedCosts {
  supplierCost: number;
  shipping: number;
  packaging: number;
  paymentFixedFee: number;
  dutiesAndTaxes: number;
  marketingAllowanceFixed?: number;
  supportAllowanceFixed?: number;
  acquisitionCostFixed?: number;
  otherFixed?: number;
}

export interface VariableRates {
  paymentProcessingRate: number;
  fxRate: number;
  returnProvisionRate: number;
  replacementProvisionRate: number;
  riskReserveRate: number;
  marketingAllowanceRate?: number;
  acquisitionCostRate?: number;
}

export class PricingError extends Error {}

export function sumFixed(c: FixedCosts): number {
  return (
    c.supplierCost +
    c.shipping +
    c.packaging +
    c.paymentFixedFee +
    c.dutiesAndTaxes +
    (c.marketingAllowanceFixed ?? 0) +
    (c.supportAllowanceFixed ?? 0) +
    (c.acquisitionCostFixed ?? 0) +
    (c.otherFixed ?? 0)
  );
}

export function sumVariable(r: VariableRates): number {
  return (
    r.paymentProcessingRate +
    r.fxRate +
    r.returnProvisionRate +
    r.replacementProvisionRate +
    r.riskReserveRate +
    (r.marketingAllowanceRate ?? 0) +
    (r.acquisitionCostRate ?? 0)
  );
}

function assertFinite(name: string, v: number) {
  if (!Number.isFinite(v)) throw new PricingError(`${name} must be a finite number`);
}

/** Round a money amount UP to the nearest minor unit so contribution is never below target. */
export function ceilMoney(amount: number, minorUnits = 2): number {
  const f = 10 ** minorUnits;
  // subtract a tiny epsilon so values like 30.770000000001 don't jump a cent
  return Math.ceil(amount * f - 1e-9) / f;
}

/** Core formula from S10.4. Returns the unrounded value. */
export function minimumSellingPriceRaw(
  fixedPerOrderCosts: number,
  variableFeeRate: number,
  targetContributionMargin: number,
): number {
  assertFinite('fixedPerOrderCosts', fixedPerOrderCosts);
  assertFinite('variableFeeRate', variableFeeRate);
  assertFinite('targetContributionMargin', targetContributionMargin);
  if (fixedPerOrderCosts < 0) throw new PricingError('fixed costs cannot be negative');
  if (variableFeeRate < 0 || targetContributionMargin < 0)
    throw new PricingError('rates cannot be negative');
  const denom = 1 - variableFeeRate - targetContributionMargin;
  if (denom <= 0)
    throw new PricingError(
      `variable rate (${variableFeeRate}) + target margin (${targetContributionMargin}) must be < 1`,
    );
  return fixedPerOrderCosts / denom;
}

export function minimumSellingPrice(
  fixedPerOrderCosts: number,
  variableFeeRate: number,
  targetContributionMargin: number,
  minorUnits = 2,
): number {
  return ceilMoney(
    minimumSellingPriceRaw(fixedPerOrderCosts, variableFeeRate, targetContributionMargin),
    minorUnits,
  );
}

export function contributionAt(price: number, fixed: number, variableRate: number): number {
  return price - fixed - price * variableRate;
}

export function contributionMargin(price: number, fixed: number, variableRate: number): number {
  if (price <= 0) throw new PricingError('price must be positive');
  return contributionAt(price, fixed, variableRate) / price;
}

export function markup(price: number, cost: number): number {
  if (cost <= 0) throw new PricingError('cost must be positive');
  return (price - cost) / cost;
}

/** Default target contribution margins (S10.3). Configurable; stored in DB `pricing_rules`. */
export const DEFAULT_TARGET_MARGINS: Record<string, { min: number; max: number }> = {
  electronics: { min: 0.12, max: 0.18 },
  home: { min: 0.2, max: 0.3 },
  fashion: { min: 0.25, max: 0.35 },
  accessories: { min: 0.25, max: 0.4 },
  personalised: { min: 0.25, max: 0.4 },
  digital_resale: { min: 0.4, max: 0.7 },
  industrial: { min: 0.1, max: 0.25 },
};

export type DirectSaleDecision =
  | { action: 'list'; price: number; contribution: number; margin: number }
  | { action: 'find_other_supplier' | 'consider_affiliate' | 'suspend'; reason: string; minPrice: number };

/**
 * S10.7: compare the calculated price with competing offers.
 * Never price below the minimum contribution unless an authorised exception is supplied.
 */
export function decideDirectSale(input: {
  fixed: FixedCosts;
  rates: VariableRates;
  targetMargin: number;
  minimumMargin: number;
  lowestCompetingPrice?: number | null;
  affiliateAlternativeExists?: boolean;
  backupSupplierExists?: boolean;
  authorisedExceptionMinMargin?: number | null;
}): DirectSaleDecision {
  const fixed = sumFixed(input.fixed);
  const variable = sumVariable(input.rates);
  const targetPrice = minimumSellingPrice(fixed, variable, input.targetMargin);
  const floorMargin = input.authorisedExceptionMinMargin ?? input.minimumMargin;
  const floorPrice = minimumSellingPrice(fixed, variable, floorMargin);
  const competing = input.lowestCompetingPrice ?? null;

  let price = targetPrice;
  if (competing !== null && competing < targetPrice) {
    // try to match the competitor without going below the floor
    if (competing >= floorPrice) price = competing;
    else {
      const reason = `competitor ${competing} below minimum viable price ${floorPrice}`;
      if (input.backupSupplierExists) return { action: 'find_other_supplier', reason, minPrice: floorPrice };
      if (input.affiliateAlternativeExists) return { action: 'consider_affiliate', reason, minPrice: floorPrice };
      return { action: 'suspend', reason, minPrice: floorPrice };
    }
  }
  const contribution = contributionAt(price, fixed, variable);
  return { action: 'list', price, contribution, margin: contribution / price };
}

/** Affiliate expected earnings (S10.1): commission adjusted by expected reversal rate. */
export function expectedAffiliateEarnings(input: {
  merchantPrice: number;
  commissionRate?: number | null;
  flatCommission?: number | null;
  expectedReversalRate: number;
  conversionRate?: number;
}): { perSale: number; perClick: number | null } {
  const gross = input.flatCommission ?? input.merchantPrice * (input.commissionRate ?? 0);
  const perSale = gross * (1 - input.expectedReversalRate);
  return { perSale, perClick: input.conversionRate != null ? perSale * input.conversionRate : null };
}
