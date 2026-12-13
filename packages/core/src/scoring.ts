/**
 * Product opportunity scoring (spec S9). Internal score only: it is NOT used to
 * rank products for customers (S9.6) — see `customerRank` for that.
 */

export const SCORE_FACTORS = [
  'customerDemand',
  'expectedContribution',
  'merchantReliability',
  'competitivePosition',
  'deliveryQuality',
  'returnRisk',
  'searchOpportunity',
  'dataQuality',
  'recurringIncome',
] as const;
export type ScoreFactor = (typeof SCORE_FACTORS)[number];
export type Weights = Record<ScoreFactor, number>;

export const DEFAULT_WEIGHTS: Weights = {
  customerDemand: 20,
  expectedContribution: 20,
  merchantReliability: 15,
  competitivePosition: 10,
  deliveryQuality: 10,
  returnRisk: 10,
  searchOpportunity: 5,
  dataQuality: 5,
  recurringIncome: 5,
};

export type ScoringProfileName = 'affiliate' | 'software' | 'digital' | 'physical';

/** Separate profiles (S9.3). Each must sum to 100. */
export const SCORING_PROFILES: Record<ScoringProfileName, Weights> = {
  physical: DEFAULT_WEIGHTS,
  affiliate: { ...DEFAULT_WEIGHTS, deliveryQuality: 5, merchantReliability: 20 },
  software: {
    ...DEFAULT_WEIGHTS,
    deliveryQuality: 0,
    returnRisk: 5,
    recurringIncome: 15,
    merchantReliability: 20,
  },
  digital: {
    ...DEFAULT_WEIGHTS,
    customerDemand: 25,
    deliveryQuality: 0,
    returnRisk: 5,
    dataQuality: 10,
    merchantReliability: 15,
    expectedContribution: 25,
    recurringIncome: 0,
    searchOpportunity: 10,
  },
};

export const DEFAULT_PUBLISH_THRESHOLD = 70;

export function validateWeights(w: Weights): void {
  const total = SCORE_FACTORS.reduce((s, f) => s + (w[f] ?? 0), 0);
  if (Math.abs(total - 100) > 1e-9) throw new Error(`weights must sum to 100 (got ${total})`);
  for (const f of SCORE_FACTORS) if ((w[f] ?? 0) < 0) throw new Error(`weight ${f} is negative`);
}

export interface ComplianceChecks {
  legal: boolean;
  licence: boolean;
  safety: boolean;
  /** Digital goods must carry commercial distribution rights (S4.4). */
  distributionRights: boolean;
}

export interface ScoreResult {
  score: number;
  breakdown: Record<ScoreFactor, number>;
  publishable: boolean;
  blockedBy: (keyof ComplianceChecks)[];
}

/**
 * @param inputs each factor normalised 0..1 (1 = best; for returnRisk 1 = lowest risk).
 *               Missing factors score 0 so incomplete data can't inflate the score.
 */
export function scoreProduct(
  inputs: Partial<Record<ScoreFactor, number>>,
  checks: ComplianceChecks,
  weights: Weights = DEFAULT_WEIGHTS,
  threshold = DEFAULT_PUBLISH_THRESHOLD,
): ScoreResult {
  validateWeights(weights);
  const breakdown = {} as Record<ScoreFactor, number>;
  let score = 0;
  for (const f of SCORE_FACTORS) {
    const raw = inputs[f];
    const v = raw == null || !Number.isFinite(raw) ? 0 : Math.min(1, Math.max(0, raw));
    breakdown[f] = v * weights[f];
    score += breakdown[f];
  }
  score = Math.round(score * 100) / 100;
  const blockedBy = (Object.keys(checks) as (keyof ComplianceChecks)[]).filter((k) => !checks[k]);
  // S9.5: mandatory checks override any numerical score.
  return { score, breakdown, publishable: blockedBy.length === 0 && score >= threshold, blockedBy };
}

/**
 * Customer-facing ranking (S9.6). Deliberately takes NO commission input.
 */
export function customerRank(p: {
  relevance: number;
  quality: number;
  value: number;
  available: boolean;
  preferenceMatch?: number;
}): number {
  if (!p.available) return 0;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return (
    0.4 * clamp(p.relevance) +
    0.25 * clamp(p.quality) +
    0.25 * clamp(p.value) +
    0.1 * clamp(p.preferenceMatch ?? 0)
  );
}
