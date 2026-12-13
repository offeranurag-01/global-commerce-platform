export interface CompareProduct {
  product: { slug: string; title: string };
  specs: { key: string; value: string; unit: string | null }[];
  offers: { price: number; currency_code: string; merchant: string | null; price_observed_at: string }[];
}

/** Up to four unique, well-formed slugs from ?p=a,b,c */
export function parseCompareSlugs(p: string | undefined): string[] {
  if (!p) return [];
  return [...new Set(p.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,200}$/.test(s)))].slice(0, 4);
}

/** Union of spec keys; a missing spec stays null (shown as "not listed"), never guessed. */
export function compareRows(items: CompareProduct[]) {
  const keys = [...new Set(items.flatMap((i) => i.specs.map((s) => s.key)))].sort();
  return keys.map((key) => {
    const values = items.map((i) => { const s = i.specs.find((x) => x.key === key); return s ? `${s.value}${s.unit ? ` ${s.unit}` : ''}` : null; });
    return { key, values, differs: new Set(values.map((v) => v ?? '')).size > 1 };
  });
}
