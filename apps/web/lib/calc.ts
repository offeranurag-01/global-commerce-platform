/**
 * Calculators for the free tools (S13). Pure functions over user inputs only:
 * no invented market prices. Where a rule of thumb is used, its source is named
 * in `note` so the user knows how the number was produced.
 */
export type FieldType = 'number' | 'select' | 'text' | 'list';
export interface Field { key: string; label: string; type: FieldType; default: string; unit?: string; options?: string[]; help?: string; min?: number }
export interface Row { label: string; value: string; strong?: boolean }
export interface Calculator { fields: Field[]; compute(v: Record<string, string>): Row[]; note?: string }

const num = (v: string | undefined) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const fmt = (x: number, d = 2) => x.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
/** "Name, 12.5" or "Name 12.5" per line → [{name, amount}] */
export function parseItems(s: string): { name: string; amount: number }[] {
  return lines(s).map((l) => { const m = l.match(/^(.*?)[,\s]+(-?\d+(?:\.\d+)?)\s*$/); return m ? { name: m[1]!.trim(), amount: Number(m[2]) } : { name: l, amount: 0 }; });
}

export function tvSize(distance: number, unit: 'cm' | 'in') {
  const dIn = unit === 'cm' ? distance / 2.54 : distance;
  // 16:9 diagonal from horizontal viewing angle θ: width = 2·d·tan(θ/2); diagonal = width / cos(atan(9/16))
  const diag = (deg: number) => (2 * dIn * Math.tan((deg / 2) * Math.PI / 180)) / Math.cos(Math.atan(9 / 16));
  return { smpte30: diag(30), thx40: diag(40) };
}

export function acBtu(areaSqFt: number, sun: string, people: number, kitchen: boolean) {
  let btu = areaSqFt * 20;
  if (sun === 'Very sunny') btu *= 1.1; else if (sun === 'Heavily shaded') btu *= 0.9;
  if (people > 2) btu += (people - 2) * 600;
  if (kitchen) btu += 4000;
  return { btu, tons: btu / 12000 };
}

export function runningCost(watts: number, hoursPerDay: number, pricePerKwh: number) {
  const kwhDay = (watts * hoursPerDay) / 1000;
  return { kwhDay, perMonth: kwhDay * 30.42 * pricePerKwh, perYear: kwhDay * 365 * pricePerKwh };
}

export function tco(price: number, yearlyRunning: number, yearlyUpkeep: number, years: number, resale: number) {
  const total = price + (yearlyRunning + yearlyUpkeep) * years - resale;
  return { total, perYear: years > 0 ? total / years : total };
}

/** Flange focal distances in mm (published mount specifications). */
export const MOUNTS: Record<string, number> = {
  'Canon EF / EF-S': 44.0, 'Canon RF': 20.0, 'Canon EF-M': 18.0, 'Nikon F': 46.5, 'Nikon Z': 16.0, 'Sony E / FE': 18.0, 'Sony A (Minolta)': 44.5,
  'Fujifilm X': 17.7, 'Fujifilm GFX': 26.7, 'Micro Four Thirds': 19.25, 'L-Mount': 20.0, 'Pentax K': 45.46, 'Leica M': 27.8,
};
export function lensFit(body: string, lens: string): string {
  if (body === lens) return 'Native fit: the lens mounts directly with full autofocus and aperture control.';
  const b = MOUNTS[body], l = MOUNTS[lens];
  if (b == null || l == null) return 'Unknown mount.';
  if (l - b >= 1) return `Adaptable: the lens flange (${l} mm) is longer than the body flange (${b} mm), so a ${(l - b).toFixed(2)} mm adapter can hold it at the right distance. Autofocus and aperture control depend on the specific adapter.`;
  return `Not practical: the lens flange (${l} mm) is not longer than the body flange (${b} mm), so it cannot focus to infinity without corrective optics.`;
}

export function packingList(days: number, climate: string, business: boolean): string[] {
  const n = Math.min(days, 7);
  const list = [`${n} sets of underwear and socks`, `${Math.ceil(n / 2)} trousers/skirts`, `${n} tops`, 'Toiletries and medication', 'Phone charger and power adapter', 'Travel documents and copies', 'Reusable water bottle'];
  if (days > 7) list.push('Laundry bag and travel detergent (plan one wash)');
  if (climate === 'Cold') list.push('Insulated jacket', 'Thermal base layer', 'Gloves, hat and scarf');
  if (climate === 'Hot') list.push('Sunscreen', 'Sunglasses and hat', 'Light breathable clothing');
  if (climate === 'Rainy') list.push('Waterproof jacket', 'Compact umbrella', 'Quick-dry shoes');
  if (business) list.push('Formal outfit', 'Laptop and charger', 'Business cards or digital contact');
  return list;
}

export const CALCULATORS: Record<string, Calculator> = {
  'tv-size': {
    fields: [{ key: 'd', label: 'Viewing distance', type: 'number', default: '250' }, { key: 'u', label: 'Unit', type: 'select', default: 'cm', options: ['cm', 'in'] }],
    compute: (v) => { const r = tvSize(num(v.d), v.u as 'cm' | 'in'); return [{ label: 'Comfortable (30° field of view)', value: `${fmt(r.smpte30, 0)}" diagonal`, strong: true }, { label: 'Cinematic (40° field of view)', value: `${fmt(r.thx40, 0)}" diagonal` }]; },
    note: 'Geometry for a 16:9 screen at a 30° (SMPTE guideline) and 40° (THX guideline) horizontal viewing angle.',
  },
  'ac-capacity': {
    fields: [{ key: 'a', label: 'Room area', type: 'number', default: '200', unit: 'sq ft' }, { key: 's', label: 'Sunlight', type: 'select', default: 'Normal', options: ['Normal', 'Very sunny', 'Heavily shaded'] }, { key: 'p', label: 'People usually in the room', type: 'number', default: '2' }, { key: 'k', label: 'Is it a kitchen?', type: 'select', default: 'No', options: ['No', 'Yes'] }],
    compute: (v) => { const r = acBtu(num(v.a), v.s ?? 'Normal', num(v.p), v.k === 'Yes'); return [{ label: 'Cooling capacity', value: `${fmt(r.btu, 0)} BTU/h`, strong: true }, { label: 'In tons', value: `${fmt(r.tons, 2)} ton` }]; },
    note: 'Uses the US ENERGY STAR room-sizing rule of thumb (about 20 BTU per sq ft, adjusted for sun, occupants and kitchens). Insulation and climate change the real figure; ask an installer for large rooms.',
  },
  'appliance-running-cost': {
    fields: [{ key: 'w', label: 'Power', type: 'number', default: '1500', unit: 'watts' }, { key: 'h', label: 'Hours used per day', type: 'number', default: '4' }, { key: 'p', label: 'Your electricity price per kWh', type: 'number', default: '8', help: 'From your electricity bill, in your currency' }],
    compute: (v) => { const r = runningCost(num(v.w), num(v.h), num(v.p)); return [{ label: 'Energy per day', value: `${fmt(r.kwhDay)} kWh` }, { label: 'Cost per month', value: fmt(r.perMonth), strong: true }, { label: 'Cost per year', value: fmt(r.perYear) }]; },
  },
  tco: {
    fields: [{ key: 'p', label: 'Purchase price', type: 'number', default: '1000' }, { key: 'r', label: 'Running cost per year (energy, subscriptions)', type: 'number', default: '50' }, { key: 'm', label: 'Upkeep per year (repairs, consumables)', type: 'number', default: '30' }, { key: 'y', label: 'Years you will keep it', type: 'number', default: '4' }, { key: 's', label: 'Expected resale value at the end', type: 'number', default: '200' }],
    compute: (v) => { const r = tco(num(v.p), num(v.r), num(v.m), num(v.y), num(v.s)); return [{ label: 'Total cost of ownership', value: fmt(r.total), strong: true }, { label: 'Per year', value: fmt(r.perYear) }]; },
  },
  'subscription-optimiser': {
    fields: [{ key: 'list', label: 'Your subscriptions (one per line: name, monthly price)', type: 'list', default: 'Streaming, 9.99\nCloud storage, 2.99\nMusic, 10.99' }, { key: 'disc', label: 'Typical discount for paying yearly', type: 'number', default: '16', unit: '%' }],
    compute: (v) => { const items = parseItems(v.list ?? ''); const m = items.reduce((s, i) => s + i.amount, 0); const d = num(v.disc) / 100; return [{ label: 'Monthly total', value: fmt(m) }, { label: 'Yearly total (paying monthly)', value: fmt(m * 12), strong: true }, { label: `If all were annual at ${v.disc}% off`, value: fmt(m * 12 * (1 - d)) }, { label: 'Possible saving per year', value: fmt(m * 12 * d) }, ...items.map((i) => ({ label: `${i.name} per year`, value: fmt(i.amount * 12) }))]; },
    note: 'Check each provider’s actual annual price before switching; discounts vary.',
  },
  'software-stack-cost': {
    fields: [{ key: 'list', label: 'Tools (one per line: name, price per seat per month)', type: 'list', default: 'CRM, 25\nProject management, 10\nEmail marketing, 15' }, { key: 'seats', label: 'Seats', type: 'number', default: '10' }],
    compute: (v) => { const items = parseItems(v.list ?? ''); const s = num(v.seats); const m = items.reduce((t, i) => t + i.amount * s, 0); return [{ label: 'Per month', value: fmt(m) }, { label: 'Per year', value: fmt(m * 12), strong: true }, { label: 'Per seat per month', value: fmt(s ? m / s : 0) }]; },
  },
  'business-software-cost': {
    fields: [{ key: 'seat', label: 'Price per seat per month', type: 'number', default: '20' }, { key: 'seats', label: 'Number of seats', type: 'number', default: '25' }, { key: 'setup', label: 'One-off setup / onboarding cost', type: 'number', default: '500' }, { key: 'years', label: 'Years', type: 'number', default: '3' }],
    compute: (v) => { const y = num(v.seat) * num(v.seats) * 12; const total = y * num(v.years) + num(v.setup); return [{ label: 'Per year', value: fmt(y) }, { label: `Total over ${v.years} years`, value: fmt(total), strong: true }]; },
  },
  'hosting-cost': {
    fields: [{ key: 'intro', label: 'Introductory monthly price', type: 'number', default: '3' }, { key: 'introMonths', label: 'Introductory term', type: 'number', default: '12', unit: 'months' }, { key: 'renew', label: 'Renewal monthly price', type: 'number', default: '8' }, { key: 'domain', label: 'Domain per year', type: 'number', default: '15' }, { key: 'extras', label: 'Add-ons per year (backups, email, SSL)', type: 'number', default: '0' }, { key: 'years', label: 'Years', type: 'number', default: '3' }],
    compute: (v) => { const months = num(v.years) * 12; const im = Math.min(months, num(v.introMonths)); const host = im * num(v.intro) + (months - im) * num(v.renew); const total = host + (num(v.domain) + num(v.extras)) * num(v.years); return [{ label: 'Hosting', value: fmt(host) }, { label: `Total over ${v.years} years`, value: fmt(total), strong: true }, { label: 'Effective per month', value: fmt(months ? total / months : 0) }]; },
    note: 'Intro prices usually rise on renewal; enter the renewal price from the provider’s terms.',
  },
  'website-dev-cost': {
    fields: [{ key: 'pages', label: 'Number of pages', type: 'number', default: '8' }, { key: 'hpp', label: 'Hours per page', type: 'number', default: '4' }, { key: 'features', label: 'Extra features (shop, booking, login…)', type: 'number', default: '1' }, { key: 'hpf', label: 'Hours per feature', type: 'number', default: '20' }, { key: 'rate', label: 'Developer hourly rate', type: 'number', default: '25' }, { key: 'buffer', label: 'Contingency', type: 'number', default: '20', unit: '%' }],
    compute: (v) => { const h = num(v.pages) * num(v.hpp) + num(v.features) * num(v.hpf); const cost = h * num(v.rate) * (1 + num(v.buffer) / 100); return [{ label: 'Estimated hours', value: fmt(h, 0) }, { label: 'Estimated cost incl. contingency', value: fmt(cost), strong: true }]; },
    note: 'An estimate from your own inputs, not a quote.',
  },
  'automation-savings': {
    fields: [{ key: 'min', label: 'Minutes per task', type: 'number', default: '15' }, { key: 'freq', label: 'Times per week', type: 'number', default: '20' }, { key: 'auto', label: 'Share automated', type: 'number', default: '80', unit: '%' }, { key: 'rate', label: 'Hourly cost of staff time', type: 'number', default: '15' }, { key: 'tool', label: 'Automation tool cost per month', type: 'number', default: '20' }],
    compute: (v) => { const hrsYr = (num(v.min) / 60) * num(v.freq) * 52 * (num(v.auto) / 100); const gross = hrsYr * num(v.rate); const net = gross - num(v.tool) * 12; return [{ label: 'Hours saved per year', value: fmt(hrsYr, 0) }, { label: 'Value of time saved per year', value: fmt(gross) }, { label: 'Net saving after tool cost', value: fmt(net), strong: true }]; },
  },
  'gaming-pc-budget': {
    fields: [{ key: 'b', label: 'Total budget', type: 'number', default: '1200' }, { key: 'focus', label: 'Main use', type: 'select', default: 'Gaming at 1440p', options: ['Gaming at 1080p', 'Gaming at 1440p', 'Gaming at 4K', 'Gaming + streaming'] }],
    compute: (v) => {
      const split: Record<string, Record<string, number>> = {
        'Gaming at 1080p': { 'Graphics card': 0.35, CPU: 0.2, Motherboard: 0.1, 'Memory (RAM)': 0.07, Storage: 0.08, 'Power supply': 0.07, Case: 0.06, Cooling: 0.04, 'Spare / OS': 0.03 },
        'Gaming at 1440p': { 'Graphics card': 0.42, CPU: 0.18, Motherboard: 0.1, 'Memory (RAM)': 0.07, Storage: 0.07, 'Power supply': 0.06, Case: 0.05, Cooling: 0.03, 'Spare / OS': 0.02 },
        'Gaming at 4K': { 'Graphics card': 0.5, CPU: 0.16, Motherboard: 0.09, 'Memory (RAM)': 0.06, Storage: 0.06, 'Power supply': 0.06, Case: 0.04, Cooling: 0.03 },
        'Gaming + streaming': { 'Graphics card': 0.34, CPU: 0.25, Motherboard: 0.1, 'Memory (RAM)': 0.09, Storage: 0.08, 'Power supply': 0.06, Case: 0.05, Cooling: 0.03 },
      };
      const s = split[v.focus ?? 'Gaming at 1440p']!;
      return Object.entries(s).map(([k, f]) => ({ label: k, value: fmt(num(v.b) * f, 0) }));
    },
    note: 'A starting split for planning; adjust to the prices you find. The graphics card matters most for gaming.',
  },
  'shopping-budget': {
    fields: [{ key: 'b', label: 'Total budget', type: 'number', default: '500' }, { key: 'list', label: 'Items with priority 1–3 (one per line: item, priority)', type: 'list', default: 'Headphones, 3\nDesk lamp, 1\nBackpack, 2' }],
    compute: (v) => { const items = parseItems(v.list ?? '').map((i) => ({ ...i, amount: Math.min(3, Math.max(1, i.amount || 1)) })); const w = items.reduce((s, i) => s + i.amount, 0); return [...items.map((i) => ({ label: i.name, value: fmt(w ? (num(v.b) * i.amount) / w : 0, 0) })), { label: 'Total', value: fmt(num(v.b), 0), strong: true }]; },
  },
  'home-office-planner': {
    fields: [{ key: 'b', label: 'Budget', type: 'number', default: '800' }, { key: 'hours', label: 'Hours at the desk per day', type: 'number', default: '8' }],
    compute: (v) => { const heavy = num(v.hours) >= 6; const s = heavy ? { 'Chair (ergonomic)': 0.35, Desk: 0.2, Monitor: 0.25, 'Keyboard & mouse': 0.08, Lighting: 0.05, 'Webcam/headset': 0.07 } : { Chair: 0.25, Desk: 0.2, Monitor: 0.3, 'Keyboard & mouse': 0.1, Lighting: 0.07, 'Webcam/headset': 0.08 }; return Object.entries(s).map(([k, f]) => ({ label: k, value: fmt(num(v.b) * f, 0) })); },
    note: 'For long days, the chair gets the largest share.',
  },
  'business-equipment-budget': {
    fields: [{ key: 'emp', label: 'Employees', type: 'number', default: '10' }, { key: 'laptop', label: 'Laptop per person', type: 'number', default: '900' }, { key: 'acc', label: 'Accessories per person', type: 'number', default: '150' }, { key: 'shared', label: 'Shared equipment (printer, network…)', type: 'number', default: '1500' }, { key: 'life', label: 'Replacement cycle', type: 'number', default: '4', unit: 'years' }],
    compute: (v) => { const total = num(v.emp) * (num(v.laptop) + num(v.acc)) + num(v.shared); return [{ label: 'Upfront total', value: fmt(total, 0), strong: true }, { label: 'Per employee', value: fmt(num(v.emp) ? total / num(v.emp) : 0, 0) }, { label: 'Yearly replacement budget', value: fmt(num(v.life) ? total / num(v.life) : 0, 0) }]; },
  },
  'travel-equipment-budget': {
    fields: [{ key: 'list', label: 'Items (one per line: item, price)', type: 'list', default: 'Cabin suitcase, 120\nTravel adapter, 20\nPower bank, 35' }, { key: 'trips', label: 'Trips per year', type: 'number', default: '3' }, { key: 'years', label: 'Years of use', type: 'number', default: '3' }],
    compute: (v) => { const t = parseItems(v.list ?? '').reduce((s, i) => s + i.amount, 0); const n = num(v.trips) * num(v.years); return [{ label: 'Total', value: fmt(t), strong: true }, { label: 'Cost per trip', value: fmt(n ? t / n : 0) }]; },
  },
  'value-score': {
    fields: [{ key: 'list', label: 'Options (one per line: name, price)', type: 'list', default: 'Option A, 300\nOption B, 420' }, { key: 'scores', label: 'Your quality score for each, 1–10, same order (one per line)', type: 'list', default: '6\n9' }],
    compute: (v) => { const o = parseItems(v.list ?? ''); const s = lines(v.scores ?? '').map(Number); const rows = o.map((x, i) => ({ name: x.name, v: x.amount > 0 ? ((s[i] ?? 0) / x.amount) * 100 : 0 })); const best = Math.max(...rows.map((r) => r.v), 0); return rows.map((r) => ({ label: r.name, value: `${fmt(r.v, 2)} points per 100 spent`, strong: r.v === best && best > 0 })); },
  },
  currency: {
    fields: [{ key: 'a', label: 'Amount', type: 'number', default: '100' }, { key: 'r', label: 'Exchange rate (1 unit = ? target units)', type: 'number', default: '83.2', help: 'Use your bank’s or card provider’s rate' }, { key: 'fee', label: 'Card / FX fee', type: 'number', default: '3.5', unit: '%' }],
    compute: (v) => { const c = num(v.a) * num(v.r); const fee = c * (num(v.fee) / 100); return [{ label: 'Converted', value: fmt(c) }, { label: 'FX fee', value: fmt(fee) }, { label: 'Total you pay', value: fmt(c + fee), strong: true }]; },
    note: 'Uses the rate you enter. Live rates will appear here once an approved exchange-rate source is connected.',
  },
  'packing-list': {
    fields: [{ key: 'd', label: 'Trip length', type: 'number', default: '5', unit: 'days' }, { key: 'c', label: 'Climate', type: 'select', default: 'Mild', options: ['Mild', 'Hot', 'Cold', 'Rainy'] }, { key: 'b', label: 'Business trip?', type: 'select', default: 'No', options: ['No', 'Yes'] }],
    compute: (v) => packingList(num(v.d), v.c ?? 'Mild', v.b === 'Yes').map((x) => ({ label: '☐', value: x })),
  },
  'lens-compatibility': {
    fields: [{ key: 'b', label: 'Camera body mount', type: 'select', default: 'Sony E / FE', options: Object.keys(MOUNTS) }, { key: 'l', label: 'Lens mount', type: 'select', default: 'Canon EF / EF-S', options: Object.keys(MOUNTS) }],
    compute: (v) => [{ label: 'Result', value: lensFit(v.b ?? '', v.l ?? ''), strong: true }],
    note: 'Based on published flange focal distances. Always check the specific adapter’s compatibility list.',
  },
};
