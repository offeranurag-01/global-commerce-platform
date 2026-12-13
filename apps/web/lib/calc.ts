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


// ─── PC build compatibility (T7) ───
export const CPU_SOCKETS = ['AM5', 'AM4', 'LGA1851', 'LGA1700', 'LGA1200'];
const SOCKET_RAM: Record<string, string[]> = { AM5: ['DDR5'], AM4: ['DDR4'], LGA1851: ['DDR5'], LGA1700: ['DDR4', 'DDR5'], LGA1200: ['DDR4'] };
const FORM_ORDER = ['Mini-ITX', 'Micro-ATX', 'ATX', 'E-ATX'];
export function pcBuildCheck(i: { cpuSocket: string; boardSocket: string; boardRam: string; ram: string; boardForm: string; caseMaxForm: string; cpuW: number; gpuW: number; psuW: number; gpuLen: number; caseGpuMax: number }) {
  const issues: string[] = [], ok: string[] = [];
  if (i.cpuSocket !== i.boardSocket) issues.push(`CPU socket ${i.cpuSocket} does not fit a ${i.boardSocket} motherboard`); else ok.push('CPU and motherboard sockets match');
  if (i.ram !== i.boardRam) issues.push(`${i.ram} memory does not fit a ${i.boardRam} motherboard`); else ok.push('Memory type matches the motherboard');
  if (!(SOCKET_RAM[i.boardSocket] ?? []).includes(i.boardRam)) issues.push(`${i.boardSocket} boards do not use ${i.boardRam}`);
  if (FORM_ORDER.indexOf(i.boardForm) > FORM_ORDER.indexOf(i.caseMaxForm)) issues.push(`A ${i.boardForm} board does not fit a case that takes up to ${i.caseMaxForm}`); else ok.push('Motherboard fits the case');
  if (i.gpuLen > 0 && i.caseGpuMax > 0) { if (i.gpuLen > i.caseGpuMax) issues.push(`Graphics card (${i.gpuLen} mm) is longer than the case allows (${i.caseGpuMax} mm)`); else ok.push('Graphics card fits the case'); }
  // Rule of thumb: components' rated power plus ~100 W for the rest, with ~30% headroom for transient spikes.
  const recommended = Math.ceil(((i.cpuW + i.gpuW + 100) * 1.3) / 50) * 50;
  if (i.psuW < recommended) issues.push(`Power supply ${i.psuW} W is below the recommended ${recommended} W`); else ok.push(`Power supply has headroom (recommended ≥ ${recommended} W)`);
  return { issues, ok, recommendedPsu: recommended };
}

// ─── Accessory compatibility (T17) ───
export function chargerCheck(chargerW: number, deviceW: number, chargerPd: boolean, devicePd: boolean, cableW: number) {
  if (devicePd && !chargerPd) return 'Charges slowly at best: the device fast-charges over USB Power Delivery, but this charger does not support it.';
  const eff = Math.min(chargerW, cableW || chargerW);
  if (eff >= deviceW) return `Full-speed charging: up to ${deviceW} W (charger ${chargerW} W, cable ${cableW || 'not limiting'}${cableW ? ' W' : ''}).`;
  if (eff >= deviceW * 0.5) return `Works, but slower: about ${eff} W of the ${deviceW} W the device can take.`;
  return `Probably too weak: ${eff} W against a ${deviceW} W device. A laptop may charge only while asleep or not at all.`;
}
export function ramUpgradeCheck(laptopType: string, moduleType: string, slots: number, soldered: boolean, maxGb: number, currentGb: number, addGb: number) {
  if (soldered && slots === 0) return 'Not upgradeable: memory is soldered and there is no free slot.';
  if (laptopType !== moduleType) return `Will not fit: the laptop uses ${laptopType}, the module is ${moduleType}.`;
  if (currentGb + addGb > maxGb) return `Over the supported maximum: ${currentGb + addGb} GB vs ${maxGb} GB supported.`;
  return `Compatible on type and capacity: ${currentGb} → ${currentGb + addGb} GB. Match the speed to the laptop's spec sheet for best results.`;
}

// ─── Laptop upgrade vs replace (T33) ───
export function upgradeAdvice(i: { ageYears: number; ramGb: number; storage: string; use: string; ramUpgradeable: boolean; batteryHealthPct: number }) {
  const needRam = i.use === 'Video/photo editing' || i.use === 'Software development' ? 16 : i.use === 'Gaming' ? 16 : 8;
  const steps: string[] = [];
  if (i.storage === 'Hard drive (HDD)') steps.push('Swap the hard drive for an SSD: the single biggest speed-up for an older laptop');
  if (i.ramGb < needRam && i.ramUpgradeable) steps.push(`Add memory to at least ${needRam} GB`);
  if (i.batteryHealthPct > 0 && i.batteryHealthPct < 70) steps.push('Replace the battery (health below 70%)');
  const blocked = i.ramGb < needRam && !i.ramUpgradeable;
  const verdict = i.ageYears >= 7 ? 'Replace: at this age, parts and OS support usually run out'
    : blocked ? `Replace: ${i.ramGb} GB is below the ${needRam} GB this use needs and memory can't be upgraded`
    : steps.length ? 'Upgrade: the fixes below are cheaper than a new laptop' : 'Keep: no obvious bottleneck for this use';
  return { verdict, steps, needRam };
}

// ─── Laptop selector (T5) ───
export function laptopSpec(use: string, portability: string) {
  const base: Record<string, { cpu: string; ram: number; storage: number; gpu: string }> = {
    'Study & browsing': { cpu: 'any recent 4-core', ram: 8, storage: 256, gpu: 'integrated' },
    'Office & business': { cpu: 'recent 6-core', ram: 16, storage: 512, gpu: 'integrated' },
    'Software development': { cpu: 'recent 8-core', ram: 16, storage: 512, gpu: 'integrated' },
    'Video/photo editing': { cpu: 'recent 8-core or better', ram: 32, storage: 1000, gpu: 'dedicated, 8 GB VRAM' },
    Gaming: { cpu: 'recent 6–8 core', ram: 16, storage: 1000, gpu: 'dedicated, 8 GB VRAM or more' },
  };
  const b = base[use] ?? base['Study & browsing']!;
  const weight = portability === 'Carry it daily' ? 'under 1.5 kg, 13–14" screen' : portability === 'Sometimes' ? 'under 2 kg, 14–15.6"' : 'any weight; 15.6–17" screen is fine';
  return { ...b, weight };
}

// ─── Software cost (T9) ───
export function softwareYearCost(users: number, perUserMonthly: number, annualDiscountPct: number, setup: number) {
  const monthly = users * perUserMonthly * 12;
  const annual = monthly * (1 - annualDiscountPct / 100);
  return { monthly, annual, firstYear: annual + setup };
}

export const CALCULATORS: Record<string, Calculator> = {
  'pc-builder': {
    fields: [
      { key: 'cs', label: 'CPU socket', type: 'select', default: 'AM5', options: CPU_SOCKETS },
      { key: 'bs', label: 'Motherboard socket', type: 'select', default: 'AM5', options: CPU_SOCKETS },
      { key: 'br', label: 'Motherboard memory type', type: 'select', default: 'DDR5', options: ['DDR4', 'DDR5'] },
      { key: 'r', label: 'Memory kit type', type: 'select', default: 'DDR5', options: ['DDR4', 'DDR5'] },
      { key: 'bf', label: 'Motherboard size', type: 'select', default: 'ATX', options: FORM_ORDER },
      { key: 'cf', label: 'Largest board the case takes', type: 'select', default: 'ATX', options: FORM_ORDER },
      { key: 'cw', label: 'CPU power (TDP / PPT)', type: 'number', default: '120', unit: 'W' },
      { key: 'gw', label: 'Graphics card power (TBP)', type: 'number', default: '250', unit: 'W' },
      { key: 'gl', label: 'Graphics card length', type: 'number', default: '300', unit: 'mm' },
      { key: 'cg', label: 'Case max GPU length', type: 'number', default: '340', unit: 'mm' },
      { key: 'p', label: 'Power supply', type: 'number', default: '750', unit: 'W' },
    ],
    compute: (v) => {
      const r = pcBuildCheck({ cpuSocket: v.cs!, boardSocket: v.bs!, boardRam: v.br!, ram: v.r!, boardForm: v.bf!, caseMaxForm: v.cf!, cpuW: num(v.cw), gpuW: num(v.gw), psuW: num(v.p), gpuLen: num(v.gl), caseGpuMax: num(v.cg) });
      return [{ label: 'Verdict', value: r.issues.length ? `${r.issues.length} problem${r.issues.length > 1 ? 's' : ''}` : 'Compatible', strong: true },
        ...r.issues.map((x) => ({ label: '✗', value: x })), ...r.ok.map((x) => ({ label: '✓', value: x })), { label: 'Recommended PSU', value: `${r.recommendedPsu} W` }];
    },
    note: 'Checks sockets, memory type, board size, GPU length and power. PSU rule of thumb: (CPU + GPU + 100 W) × 1.3. Always confirm with each maker’s compatibility list (e.g. BIOS version for new CPUs).',
  },
  compatibility: {
    fields: [
      { key: 'kind', label: 'What are you checking?', type: 'select', default: 'Charger → device', options: ['Charger → device', 'Memory upgrade → laptop'] },
      { key: 'cw', label: 'Charger output', type: 'number', default: '65', unit: 'W', help: 'Charger check' },
      { key: 'dw', label: 'Device maximum charging', type: 'number', default: '65', unit: 'W', help: 'Charger check' },
      { key: 'cpd', label: 'Charger supports USB Power Delivery?', type: 'select', default: 'Yes', options: ['Yes', 'No'] },
      { key: 'dpd', label: 'Device fast-charges via USB-C PD?', type: 'select', default: 'Yes', options: ['Yes', 'No'] },
      { key: 'cab', label: 'Cable rating (0 if unknown)', type: 'number', default: '60', unit: 'W', help: 'Most USB-C cables carry 60 W; 100 W/240 W cables are marked' },
      { key: 'lt', label: 'Laptop memory type', type: 'select', default: 'DDR5 SO-DIMM', options: ['DDR4 SO-DIMM', 'DDR5 SO-DIMM', 'LPDDR (soldered)'], help: 'Memory check' },
      { key: 'mt', label: 'Module type', type: 'select', default: 'DDR5 SO-DIMM', options: ['DDR4 SO-DIMM', 'DDR5 SO-DIMM'] },
      { key: 'slots', label: 'Free memory slots', type: 'number', default: '1' },
      { key: 'max', label: 'Maximum supported memory', type: 'number', default: '64', unit: 'GB' },
      { key: 'cur', label: 'Installed now', type: 'number', default: '16', unit: 'GB' },
      { key: 'add', label: 'Adding', type: 'number', default: '16', unit: 'GB' },
    ],
    compute: (v) => v.kind === 'Charger → device'
      ? [{ label: 'Result', value: chargerCheck(num(v.cw), num(v.dw), v.cpd === 'Yes', v.dpd === 'Yes', num(v.cab)), strong: true }]
      : [{ label: 'Result', value: ramUpgradeCheck(v.lt === 'LPDDR (soldered)' ? 'LPDDR' : v.lt!, v.mt!, num(v.slots), v.lt === 'LPDDR (soldered)', num(v.max), num(v.cur), num(v.add)), strong: true }],
    note: 'Based on the numbers you enter from the product labels or spec sheets.',
  },
  'laptop-upgrade': {
    fields: [
      { key: 'age', label: 'Laptop age', type: 'number', default: '4', unit: 'years' },
      { key: 'ram', label: 'Memory installed', type: 'number', default: '8', unit: 'GB' },
      { key: 'up', label: 'Can memory be upgraded?', type: 'select', default: 'Yes', options: ['Yes', 'No / not sure'] },
      { key: 'st', label: 'Storage', type: 'select', default: 'Hard drive (HDD)', options: ['Hard drive (HDD)', 'SSD'] },
      { key: 'bat', label: 'Battery health (0 if unknown)', type: 'number', default: '0', unit: '%' },
      { key: 'use', label: 'Main use', type: 'select', default: 'Office & business', options: ['Study & browsing', 'Office & business', 'Software development', 'Video/photo editing', 'Gaming'] },
    ],
    compute: (v) => { const r = upgradeAdvice({ ageYears: num(v.age), ramGb: num(v.ram), storage: v.st!, use: v.use!, ramUpgradeable: v.up === 'Yes', batteryHealthPct: num(v.bat) }); return [{ label: 'Verdict', value: r.verdict, strong: true }, ...r.steps.map((x, i) => ({ label: `Step ${i + 1}`, value: x }))]; },
    note: 'General guidance from common bottlenecks; check your model’s manual for what can be replaced.',
  },
  'laptop-selector': {
    fields: [
      { key: 'use', label: 'Main use', type: 'select', default: 'Office & business', options: ['Study & browsing', 'Office & business', 'Software development', 'Video/photo editing', 'Gaming'] },
      { key: 'port', label: 'How often will you carry it?', type: 'select', default: 'Sometimes', options: ['Carry it daily', 'Sometimes', 'Rarely leaves the desk'] },
    ],
    compute: (v) => { const r = laptopSpec(v.use!, v.port!); return [{ label: 'Processor', value: r.cpu }, { label: 'Memory', value: `${r.ram} GB or more`, strong: true }, { label: 'Storage', value: `${r.storage >= 1000 ? '1 TB' : `${r.storage} GB`} SSD or more` }, { label: 'Graphics', value: r.gpu }, { label: 'Size & weight', value: r.weight }]; },
    note: 'Minimums for a comfortable few years of use. Matching laptops from our approved partners are listed below.',
  },
  'software-recommender': {
    fields: [
      { key: 'u', label: 'Users', type: 'number', default: '5' },
      { key: 'p', label: 'Price per user per month', type: 'number', default: '12' },
      { key: 'd', label: 'Annual billing discount', type: 'number', default: '17', unit: '%' },
      { key: 's', label: 'One-off setup / migration', type: 'number', default: '0' },
    ],
    compute: (v) => { const r = softwareYearCost(num(v.u), num(v.p), num(v.d), num(v.s)); return [{ label: 'Paying monthly, per year', value: fmt(r.monthly) }, { label: 'Paying annually, per year', value: fmt(r.annual), strong: true }, { label: 'Annual billing saves', value: fmt(r.monthly - r.annual) }, { label: 'First-year total', value: fmt(r.firstYear) }]; },
    note: 'Compare the true yearly cost of plans; software from our approved partners is listed below.',
  },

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
