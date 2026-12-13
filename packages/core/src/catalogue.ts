/**
 * Catalogue planning (spec S5). The listed allocation sums to exactly 50,000
 * (verified by test). `rebalanceAllocation` rescales it for milestones
 * (1k/5k/10k/25k) or after the owner edits per-category targets.
 */

export const SPEC_CATEGORY_ALLOCATION: Record<string, number> = {
  electronics: 5000,
  'home-kitchen': 5000,
  'fashion-lifestyle': 5000,
  'beauty-personal-care': 2000,
  'sports-fitness': 2000,
  'automobile-accessories': 2000,
  'pet-products': 1500,
  'office-business': 2000,
  'industrial-commercial': 2000,
  'ai-products': 2500,
  'software-saas': 4000,
  'digital-products': 6000,
  education: 2000,
  travel: 1000,
  'professional-services': 1500,
  'gifts-personalised': 3000,
  'garden-outdoor': 1500,
  'hobbies-creative': 2000,
};

export const CATALOGUE_MILESTONES = [1000, 5000, 10000, 25000, 50000] as const;
export const PRIMARY_TARGET = 50000;

export function sumAllocation(a: Record<string, number>): number {
  return Object.values(a).reduce((s, n) => s + n, 0);
}

/**
 * Scale an allocation proportionally to an exact total using the largest-remainder
 * method, so the result is integer and sums exactly to `target`.
 */
export function rebalanceAllocation(
  allocation: Record<string, number>,
  target: number,
): Record<string, number> {
  if (!Number.isInteger(target) || target < 0) throw new Error('target must be a non-negative integer');
  const keys = Object.keys(allocation);
  const total = sumAllocation(allocation);
  if (total <= 0) throw new Error('allocation total must be positive');
  const exact = keys.map((k) => ({ k, v: (allocation[k]! / total) * target }));
  const out: Record<string, number> = {};
  let assigned = 0;
  for (const e of exact) {
    out[e.k] = Math.floor(e.v);
    assigned += out[e.k]!;
  }
  const remainder = target - assigned;
  exact
    .map((e) => ({ k: e.k, frac: e.v - Math.floor(e.v), base: allocation[e.k]! }))
    .sort((a, b) => b.frac - a.frac || b.base - a.base || a.k.localeCompare(b.k))
    .slice(0, remainder)
    .forEach((e) => (out[e.k]! += 1));
  return out;
}

export function nextMilestone(uniqueProducts: number): number | null {
  return CATALOGUE_MILESTONES.find((m) => m > uniqueProducts) ?? null;
}
