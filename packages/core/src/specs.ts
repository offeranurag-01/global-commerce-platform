/**
 * Technical specs from a supplier's own product text (owner item 3, 17 Dec: "complete technical product descriptions").
 * The text is untrusted: only labelled facts that are literally present are kept ("Material: ABS" becomes Material = ABS).
 * Nothing is inferred, translated into claims or made up; values are cut short and stripped of links and markup.
 */
export interface Spec { key: string; value: string; unit?: string }

/** Label variants (lower case) → the label shown to shoppers. Only these are extracted. */
const LABELS: [RegExp, string][] = [
  [/material(?:s)?|product material|fabric|shell material/, 'Material'],
  [/colou?r(?:s)?|product colou?r/, 'Colour'],
  [/(?:product )?size|dimensions?|product dimensions?|item size/, 'Size'],
  [/(?:product |net |item )?weight/, 'Weight'],
  [/battery capacity|capacity/, 'Capacity'],
  [/battery(?: type)?/, 'Battery'],
  [/(?:rated )?power|wattage|output power/, 'Power'],
  [/(?:rated |input |working )?voltage/, 'Voltage'],
  [/input/, 'Input'],
  [/output/, 'Output'],
  [/charging time/, 'Charging time'],
  [/(?:working|use|usage|playing|play|standby) time|battery life/, 'Battery life'],
  [/bluetooth(?: version)?/, 'Bluetooth'],
  [/(?:transmission |wireless )?(?:distance|range)/, 'Range'],
  [/waterproof(?: (?:grade|rating|level))?|ip rating/, 'Water resistance'],
  [/charging (?:port|interface)|interface|port/, 'Port'],
  [/compatib(?:le|ility)(?: (?:models?|with|devices?))?|applicable (?:models?|devices?)/, 'Compatible with'],
  [/screen size|display size/, 'Screen size'],
  [/resolution/, 'Resolution'],
  [/model(?: number)?/, 'Model'],
  [/style/, 'Style'],
  [/(?:package|packing) (?:list|includes?|contents?)|in the box/, 'In the box'],
];
const ANY_LABEL = new RegExp(`(?:^|[\\s.;,|•\\-])(${LABELS.map(([r]) => r.source).join('|')})\\s*[:：]\\s*`, 'gi');
const UNIT = /^(\d+(?:\.\d+)?)\s*(mah|wh|w|v|kg|g|lbs?|oz|cm|mm|m|in|inch|inches|ft|ml|l|hours?|hrs?|h|mins?|minutes|m|ft|ghz|mhz)\.?$/i;

const clean = (v: string) => v.replace(/https?:\/\/\S+/g, '').replace(/<[^>]*>/g, ' ').replace(/[*_#]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;.:-]+|[\s,;.:-]+$/g, '').trim();

export function extractSpecs(text: string | null | undefined): Spec[] {
  if (!text) return [];
  const t = text.replace(/<br\s*\/?>|<\/?(?:p|li|div|tr|h[1-6])\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').slice(0, 6000);
  const hits: { label: string; at: number; start: number; end: number }[] = [];
  for (const m of t.matchAll(ANY_LABEL)) {
    const raw = m[1]!.toLowerCase().trim();
    const label = LABELS.find(([r]) => new RegExp(`^(?:${r.source})$`).test(raw))?.[1];
    if (label) hits.push({ label, at: m.index!, start: m.index! + m[0].length, end: t.length });
  }
  // A value runs until the next label, a line break or 120 characters.
  for (let i = 0; i < hits.length - 1; i++) hits[i]!.end = hits[i + 1]!.at + 1;
  const out = new Map<string, Spec>();
  for (const h of hits) {
    let v = t.slice(h.start, h.end).split(/\n/)[0]!;
    v = clean(v.slice(0, 120));
    if (!v || v.length < 1 || /^(n\/?a|none|null|-|other|others)$/i.test(v) || out.has(h.label)) continue;
    const u = v.match(UNIT);
    out.set(h.label, u ? { key: h.label, value: u[1]!, unit: u[2]!.toLowerCase() } : { key: h.label, value: v });
  }
  return [...out.values()].slice(0, 12);
}
