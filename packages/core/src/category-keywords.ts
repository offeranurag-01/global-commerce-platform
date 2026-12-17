/**
 * Extra words that identify a physical subcategory when a product title does not name it (A10).
 * Rule-based and explainable: a product is placed only on a keyword hit, never guessed.
 */
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "Women's clothing": ['dress', 'skirt', 'blouse', 'leggings', 'bra', 'lingerie', 'bikini', 'swimsuit', 'cardigan', 'jumpsuit', 'maternity', 'gown', 'kaftan'],
  "Men's clothing": ['boxer', 'boxers', 'polo shirt', 'chinos', 'blazer'],
  'Fashion accessories': ['scarf', 'belt', 'hat', 'beanie', 'cap', 'gloves', 'sunglasses', 'hair clip', 'socks', 't-shirt', 'tshirt', 'tee', 'hoodie', 'sweatshirt', 'jacket', 'coat', 'jeans', 'trousers', 'shorts', 'top', 'sweater', 'jumper', 'shirt', 'pyjama', 'pajama', 'apparel', 'clothing'],
  Footwear: ['shoe', 'shoes', 'sneaker', 'trainer', 'boot', 'boots', 'sandal', 'slipper', 'heels', 'loafer'],
  Bags: ['bag', 'backpack', 'handbag', 'tote', 'wallet', 'purse', 'clutch', 'crossbody', 'satchel', 'card holder', 'cardholder'],
  Watches: ['watch', 'wristwatch'],
  Jewellery: ['necklace', 'ring', 'earring', 'earrings', 'bracelet', 'pendant', 'jewelry', 'anklet', 'brooch'],
  Luggage: ['suitcase', 'luggage', 'carry-on', 'duffel'],
  'Mobile accessories': ['phone case', 'iphone', 'samsung', 'charger', 'charging', 'cable', 'power bank', 'screen protector', 'phone holder', 'magsafe', 'usb'],
  'Computer accessories': ['keyboard', 'mouse', 'laptop stand', 'webcam', 'usb hub', 'mouse pad', 'docking'],
  Headphones: ['headphone', 'headphones', 'earbuds', 'earphones', 'headset', 'airpods'],
  Speakers: ['speaker', 'soundbar', 'bluetooth speaker'],
  Smartwatches: ['smartwatch', 'smart watch'],
  'Fitness trackers': ['fitness tracker', 'smart band', 'smart ring'],
  'Gaming accessories': ['gaming', 'controller', 'gamepad', 'joystick'],
  Cameras: ['camera', 'dashcam', 'dash cam', 'action cam'],
  'Smart home products': ['smart plug', 'smart bulb', 'security camera', 'doorbell', 'smart home', 'wifi plug'],
  'Kitchen appliances': ['blender', 'kettle', 'toaster', 'air fryer', 'coffee maker', 'mixer', 'juicer', 'grinder'],
  Cookware: ['pan', 'pot', 'wok', 'knife', 'knives', 'cutting board', 'baking', 'utensil', 'spatula', 'mug', 'cup', 'bottle', 'tumbler', 'lunch box', 'kitchen'],
  'Home decoration': ['decor', 'vase', 'wall art', 'poster', 'canvas', 'cushion', 'pillow', 'rug', 'curtain', 'candle', 'frame', 'mirror', 'tapestry', 'clock', 'decorative', 'ornament'],
  Lighting: ['lamp', 'light', 'lights', 'led', 'lantern', 'night light', 'bulb', 'string lights'],
  'Bedroom products': ['bedding', 'duvet', 'sheet', 'blanket', 'throw', 'mattress'],
  'Bathroom accessories': ['shower', 'towel', 'bath', 'toothbrush holder', 'soap dispenser'],
  'Storage solutions': ['organizer', 'organiser', 'storage', 'basket', 'box', 'rack', 'hook', 'hanger', 'shelf'],
  'Cleaning accessories': ['cleaning', 'mop', 'brush', 'duster', 'vacuum', 'lint'],
  'Beauty accessories': ['makeup', 'cosmetic', 'nail', 'eyelash', 'lash', 'brush set', 'mirror', 'beauty'],
  'Hair care': ['hair', 'comb', 'hairbrush', 'hair dryer', 'straightener', 'curler', 'wig'],
  'Grooming accessories': ['shaver', 'razor', 'trimmer', 'grooming'],
  'Personal care equipment': ['massager', 'massage', 'posture', 'electric toothbrush'],
  'Sports equipment': ['jersey', 'soccer', 'football', 'basketball', 'baseball', 'volleyball', 'tennis', 'badminton', 'golf', 'racket', 'racquet', 'hockey', 'cricket', 'shin guard', 'goalkeeper', 'sportswear', 'home kit', 'away kit', 'third kit', 'football kit', 'soccer kit', 'training kit'],
  'Home entertainment': ['tv', 'television', 'projector', 'media player', 'streaming stick', 'tv stick', 'tv box', 'home theater', 'home theatre', 'remote control'],
  'Fitness accessories': ['dumbbell', 'kettlebell', 'resistance band', 'jump rope', 'fitness', 'gym', 'workout', 'exercise'],
  'Yoga products': ['yoga', 'pilates'],
  'Camping accessories': ['camping', 'tent', 'sleeping bag', 'hiking', 'flashlight', 'torch'],
  'Cycling accessories': ['bike', 'bicycle', 'cycling'],
  'Car accessories': ['car', 'vehicle', 'auto', 'tyre', 'tire', 'steering'],
  'Pet accessories': ['dog', 'cat', 'pet', 'puppy', 'kitten', 'leash', 'collar', 'harness'],
  'Pet toys': ['chew toy', 'cat toy', 'dog toy', 'toy', 'toys', 'ball', 'teaser'],
  'Pet furniture': ['bed', 'house', 'scratcher', 'scratching', 'cushion', 'mat', 'tree', 'kennel'],
  'Pet travel products': ['carrier', 'stroller', 'seat cover', 'travel'],
  'Office stationery': ['notebook', 'pen', 'pencil', 'planner', 'journal', 'sticky notes', 'stationery', 'desk organizer', 'sticker'],
  'Art supplies': ['paint', 'brush pens', 'sketch', 'canvas board', 'markers', 'watercolor', 'watercolour'],
  'Craft materials': ['craft', 'diy', 'beads', 'yarn', 'sewing', 'embroidery'],
  'Gardening tools': ['garden', 'gardening', 'planter', 'pot plant', 'watering', 'seed'],
  'Outdoor furniture': ['patio', 'hammock'],
  'Furniture': ['chair', 'table', 'desk', 'sofa', 'stool', 'cabinet'],
  'Custom merchandise': ['custom', 'personalised', 'personalized', 'logo', 'print'],
};

/** Bump when the rules change: A10 then re-checks products that already have a category. */
export const CATEGORY_RULES_VERSION = 4;

/** Category-name words too broad to identify what a product is ("Home entertainment", "Office furniture", "Women's clothing"). */
const GENERIC_NAME_WORDS = new Set(['home', 'office', 'women', 'woman', 'men', 'man', 'mens', 'womens', 'personal', 'care', 'product', 'products',
  'accessory', 'accessories', 'equipment', 'smart', 'supplies', 'business', 'commercial', 'general', 'approved', 'merchants', 'suppliers', 'from',
  'interior', 'solutions', 'materials', 'tools', 'items', 'devices', 'outdoor', 'custom', 'personalised', 'professional', 'electronics', 'fashion', 'creative', 'style', 'modern', 'entertainment', 'sports']);

/** Pet items are scoped to Pet Products only when the title says the item is for an animal; a "cat paw mug" is still a mug. */
const PET_ITEM = /\b(pets?|puppy|puppies|kitten|kittens)\b|\bfor (your |small |large |medium )?(dogs?|cats?|rabbits?)\b|\b(dogs?|cats?) (leash|collar|harness|toy|toys|bed|bowl|feeder|brush|comb|carrier|house|scratcher|grooming|deshedding)\b/;

/** "Grooming accessories" exists under both Beauty and Pet Products; the pet one has its own words. */
const PET_GROOMING = ['grooming', 'deshedding', 'hair remover', 'brush', 'comb', 'glove', 'mitt', 'nail clipper', 'clipper', 'shampoo', 'trimmer'];

export type CategoryCandidate = { id: string; name: string; parent?: string | null };

function norm(s: string): string {
  return ` ${s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
}
/** Whole-word hit; a trailing plural "s" or "es" on the title word also matches. */
function hasWord(text: string, phrase: string): boolean {
  const p = norm(phrase).trim();
  if (!p) return false;
  return text.includes(` ${p} `) || text.includes(` ${p}s `) || text.includes(` ${p}es `);
}
function nameTokens(name: string): string[] {
  return norm(name).trim().split(' ').filter((t) => t.length > 3 && !GENERIC_NAME_WORDS.has(t));
}
/** "Watches" matches watch/watches, "Bags" bag/bags, "Lighting" lighting. */
function hasNameWord(text: string, tok: string): boolean {
  return hasWord(text, tok) || (tok.endsWith('es') && hasWord(text, tok.slice(0, -2))) || (tok.endsWith('s') && hasWord(text, tok.slice(0, -1)));
}

/**
 * Rule-based category for a product (A10). Explainable: a category wins only on whole-word hits of its own distinctive
 * name words (2 points) or its product keywords (1 point, half for the feed's own category text). Audience words such as
 * "women", "men" or "office" never decide on their own. Returns null when nothing matches, so nothing is guessed.
 */
export function categoriseProduct(title: string, sourceCategory: string | null | undefined, cats: CategoryCandidate[]):
  { id: string; name: string; score: number; titleScore: number; scores: Map<string, number>; titleScores: Map<string, number> } | null {
  const t = norm(title); const src = norm(sourceCategory ?? '');
  const petItem = PET_ITEM.test(t) || /\bpet\b/.test(src);
  const scores = new Map<string, number>(); const titleScores = new Map<string, number>();
  let best: { id: string; name: string; score: number; titleScore: number } | null = null;
  for (const c of cats) {
    const isPet = c.parent === 'Pet Products';
    if (isPet && !petItem) continue;
    if (petItem && c.parent && !isPet && cats.some((x) => x.parent === 'Pet Products')) continue;
    let score = 0; let titleScore = 0;
    for (const tok of nameTokens(c.name)) { if (hasNameWord(t, tok)) { score += 2; titleScore += 2; } else if (hasNameWord(src, tok)) score += 1; }
    const keywords = isPet && c.name === 'Grooming accessories' ? PET_GROOMING : CATEGORY_KEYWORDS[c.name] ?? [];
    // A multi-word phrase ("power bank", "home kit") is more specific than a single word, so it counts double.
    for (const k of keywords) { const w = k.includes(' ') ? 2 : 1; if (hasWord(t, k)) { score += w; titleScore += w; } else if (hasWord(src, k)) score += w / 2; }
    // A pet item with no more specific match is still a pet accessory.
    if (isPet && c.name === 'Pet accessories' && score === 0) score = 0.5;
    scores.set(c.id, score); titleScores.set(c.id, titleScore);
    if (score > 0 && (!best || score > best.score)) best = { id: c.id, name: c.name, score, titleScore };
  }
  return best ? { ...best, scores, titleScores } : null;
}
