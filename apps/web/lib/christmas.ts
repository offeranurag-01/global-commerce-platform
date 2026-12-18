/**
 * Christmas 2026 gift collections (launch campaign, US market).
 * Products come only from the live catalogue (category / price filters, US offers).
 * The copy is practical advice; it names no product, price, rating or review that is not in the catalogue.
 * Server renders never send free-text queries, so they do not pollute search_history (a demand signal for S9).
 */
export interface GiftSource { category?: string; maxPrice?: number }
export interface GiftCollection {
  slug: string;
  title: string; // <title> and H1
  description: string; // meta description ≤ 160
  intro: string;
  sources: GiftSource[];
  tips: string[];
  faq: { q: string; a: string }[];
  /** Digital collections arrive instantly, so the delivery warning differs. */
  instant?: boolean;
}

export const CHRISTMAS_YEAR = 2026;
export const CHRISTMAS_MARKET = 'US';
/** Campaign surfaces (banner, home block) disappear after this moment. Pages stay for next year. */
export const CHRISTMAS_ENDS = new Date('2026-12-26T08:00:00Z');
export const christmasActive = (now = new Date()) => now < CHRISTMAS_ENDS;

export const GIFT_COLLECTIONS: GiftCollection[] = [
  {
    slug: 'stocking-stuffers-under-25',
    title: 'Stocking stuffers under $25',
    description: 'Small Christmas gifts under $25 from approved US sellers, with prices checked and honest delivery dates.',
    intro: 'Good stocking stuffers are small, useful and easy to swap. Think of things people use up or replace: chargers and cables, kitchen gadgets, desk accessories, pet toys.',
    sources: [{ maxPrice: 25 }],
    tips: [
      'Pick things that get used daily. A spare charging cable beats a novelty that ends up in a drawer.',
      'Check the plug and charger type for tech items: most current phones use USB-C.',
      'Ask for a gift receipt when the seller offers one.',
    ],
    faq: [
      { q: 'How much should a stocking stuffer cost?', a: 'Most people keep each item between $5 and $25 and fill a stocking with three to six of them.' },
      { q: 'Will it arrive before Christmas?', a: 'Items sold by BuySense ship in about 1–2 weeks, so they arrive after December 25: a good New Year or treat-yourself gift. For items from partner stores, the store shows its delivery date at checkout. Check it before you pay.' },
    ],
  },
  {
    slug: 'gifts-under-50',
    title: 'Christmas gifts under $50',
    description: 'Christmas gift ideas under $50 from approved US sellers: tech, home, fitness and more, with checked prices and honest delivery information.',
    intro: 'Under $50 is the sweet spot for gifts for friends, colleagues and extended family: enough for something genuinely useful without overspending.',
    sources: [{ maxPrice: 50 }],
    tips: [
      'Set the budget per person first, then choose; it stops the list from creeping up.',
      'Compare the same model across stores: the cheapest listing is not always the cheapest once delivery is added.',
      'Use a price-drop alert if you are buying early for next year.',
    ],
    faq: [
      { q: 'What is a good Christmas gift under $50?', a: 'Something the person will use often: a quality accessory for a device they already own, a kitchen tool, or a fitness item for a hobby they already have.' },
    ],
  },
  {
    slug: 'gifts-under-100',
    title: 'Christmas gifts under $100',
    description: 'Bigger Christmas gifts under $100 from approved US sellers, with prices checked, total-cost tips and delivery dates to watch.',
    intro: 'Up to $100 covers most gifts for partners, parents and close friends. At this price, compatibility and returns matter as much as the price.',
    sources: [{ maxPrice: 100 }],
    tips: [
      'For electronics, confirm compatibility (phone, charger standard, app support) before you buy.',
      'Read the return window: many US retailers extend holiday returns into January, but not all do.',
      'Check the warranty is valid in the US if the seller ships from abroad.',
    ],
    faq: [
      { q: 'Are holiday returns extended?', a: 'Many large US retailers extend returns for holiday purchases. Each store sets its own policy, so check it on the store’s page before you buy.' },
    ],
  },
  {
    slug: 'tech-gifts',
    title: 'Tech gifts for Christmas',
    description: 'Christmas tech gifts from approved US sellers: headphones, speakers, smartwatches, phone and gaming accessories. Prices checked, compatibility tips included.',
    intro: 'Tech gifts go wrong in one way more than any other: they do not work with what the person already owns. Match the gift to their phone, computer and charger first.',
    sources: [
      { category: 'electronics--headphones' }, { category: 'electronics--speakers' }, { category: 'electronics--smartwatches' },
      { category: 'electronics--mobile-accessories' }, { category: 'electronics--gaming-accessories' }, { category: 'electronics--computer-accessories' },
    ],
    tips: [
      'Smartwatches: check iPhone or Android support; some work with only one.',
      'Chargers: a USB-C Power Delivery charger works with most current phones, tablets and many laptops. Our compatibility checker confirms the wattage.',
      'Headphones: over-ear models suit long listening at home; earbuds suit commuting and the gym.',
    ],
    faq: [
      { q: 'What tech gift works for almost anyone?', a: 'A fast USB-C charger, a power bank or a good cable. Almost everyone uses them, and they are hard to get wrong if you match the connector.' },
    ],
  },
  {
    slug: 'gifts-for-home-cooks',
    title: 'Christmas gifts for home cooks',
    description: 'Christmas gifts for people who love to cook: kitchen appliances and cookware from approved US sellers, with prices checked and running-cost tips.',
    intro: 'Cooks usually already own the basics, so upgrades and specialist tools land better than generic sets.',
    sources: [{ category: 'home-kitchen--kitchen-appliances' }, { category: 'home-kitchen--cookware' }],
    tips: [
      'Check counter space before buying a large appliance.',
      'For appliances, the running cost calculator shows what it costs to use each month.',
      'Cookware: check it works on their stove (induction cooktops need magnetic pans).',
    ],
    faq: [
      { q: 'Does cookware work on an induction cooktop?', a: 'Only if the base is magnetic. Look for “induction compatible” in the listing, or test with a fridge magnet.' },
    ],
  },
  {
    slug: 'fitness-gifts',
    title: 'Fitness and outdoor gifts for Christmas',
    description: 'Christmas gifts for active people: fitness accessories, yoga, cycling and camping gear from approved US sellers, with prices checked.',
    intro: 'The best fitness gifts support a habit the person already has. A gift that assumes a new hobby rarely gets used.',
    sources: [{ category: 'sports-fitness' }],
    tips: [
      'Sizes matter for clothing and some equipment; a gift receipt makes swaps easy.',
      'Fitness trackers: check phone compatibility and whether features need a subscription.',
    ],
    faq: [
      { q: 'Do fitness trackers need a subscription?', a: 'Some brands lock advanced features behind a monthly plan. The listing or the brand’s site says which.' },
    ],
  },
  {
    slug: 'gifts-for-pet-lovers',
    title: 'Christmas gifts for pets and pet lovers',
    description: 'Christmas gifts for dogs, cats and their owners: toys, accessories and personalised pet gifts from approved US sellers, prices checked.',
    intro: 'Pet gifts are some of the easiest to get right: toys wear out, and accessories get replaced.',
    sources: [{ category: 'pet-products' }],
    tips: ['Choose toys sized for the animal; small toys can be a choking risk for large dogs.', 'Check materials are pet-safe and washable.'],
    faq: [{ q: 'What is a safe toy for a dog?', a: 'One larger than the dog’s mouth can swallow, made for its chewing strength, and checked regularly for damage.' }],
  },
  {
    slug: 'last-minute-digital-gifts',
    title: 'Last-minute digital gifts that arrive instantly',
    description: 'Missed the shipping cut-off? Digital Christmas gifts that arrive instantly: courses, software, templates and subscriptions from approved sellers.',
    intro: 'If it is too late for anything to ship, a digital gift still arrives on time: an online course, a software or app subscription, or a set of templates and planners.',
    sources: [{ category: 'education' }, { category: 'digital-products' }, { category: 'software-saas' }, { category: 'ai-products' }],
    tips: [
      'Check whether a subscription renews automatically, and at what price, before gifting it.',
      'Courses: look at the format (video, live, self-paced) and whether the certificate costs extra.',
      'Print a card with the access details so there is something to open on the day.',
    ],
    faq: [
      { q: 'Can I give a subscription as a gift?', a: 'Many services sell gift codes or gift memberships. Where they do not, you can pay for a plan and share access, if the service’s terms allow it.' },
    ],
    instant: true,
  },
];

export const giftBySlug = (slug: string) => GIFT_COLLECTIONS.find((g) => g.slug === slug);

/* ─── New Year 2027 (resolutions season; same honesty rules) ─── */
export const NEW_YEAR = 2027;
export const NEW_YEAR_ENDS = new Date('2027-01-20T00:00:00Z');
export const newYearActive = (now = new Date()) => now < NEW_YEAR_ENDS;

export const NEW_YEAR_COLLECTIONS: GiftCollection[] = [
  {
    slug: 'fitness-resolutions',
    title: 'New Year fitness: gear for your resolution',
    description: 'Start a New Year fitness resolution with gear that gets used: fitness accessories, yoga, trackers and outdoor kit from approved sellers, prices checked.',
    intro: 'Most resolutions fade because the start is too big. Buy for the habit you will actually do three times a week, not the one you wish you would do.',
    sources: [{ category: 'sports-fitness' }],
    tips: [
      'Start with the minimum kit for one activity; add more once the habit sticks.',
      'Home workouts: resistance bands and a mat cover a lot of exercises in little space.',
      'Trackers: check phone compatibility and whether features need a subscription.',
    ],
    faq: [{ q: 'What should I buy to start working out at home?', a: 'A mat and a set of resistance bands or adjustable dumbbells cover most beginner routines. Add equipment once you know what you enjoy.' }],
  },
  {
    slug: 'home-organisation',
    title: 'New Year home organisation: storage that works',
    description: 'Declutter for the New Year: storage and organisation products from approved sellers, with measuring tips so everything fits. Prices checked.',
    intro: 'Organising works in one order: declutter first, measure second, buy storage last. Buying boxes before you know what stays is how clutter multiplies.',
    sources: [{ category: 'home-kitchen--storage-solutions' }, { category: 'home-kitchen--organisation-products' }, { category: 'home-kitchen--cleaning-accessories' }],
    tips: ['Measure shelf depth and height before buying bins.', 'Clear or labelled containers make it easier to keep the system going.', 'Start with one drawer or shelf, not a whole room.'],
    faq: [{ q: 'Where should I start decluttering?', a: 'Pick the smallest space you use every day, such as one kitchen drawer. A quick win makes the next space easier.' }],
  },
  {
    slug: 'productivity-planners',
    title: 'New Year productivity: planners, templates and tools',
    description: 'Plan the year: digital planners, templates, courses and productivity software from approved sellers. Many are delivered instantly.',
    intro: 'A planning system only helps if you open it every day. Choose the simplest format you will actually use, paper-style or digital.',
    sources: [{ category: 'digital-products' }, { category: 'education' }, { category: 'office-business--office-stationery' }, { category: 'ai-products--ai-productivity-tools' }],
    tips: ['Check if a subscription renews automatically, and at what price.', 'Use our subscription cost optimiser to see what your apps cost per year before adding another.'],
    faq: [{ q: 'Digital or paper planner?', a: 'Digital suits people who already live in their calendar and phone; paper suits people who think better writing by hand. Both work if used daily.' }],
    instant: true,
  },
  {
    slug: 'new-year-party',
    title: 'New Year’s Eve party: lights, decor and speakers',
    description: 'Host New Year’s Eve at home: lighting, decorations, speakers and kitchen helpers from approved sellers, with delivery dates to check before December 31.',
    intro: 'For a party at home, three things matter most: light, sound and enough serving space. Everything else is a nice extra.',
    sources: [{ category: 'home-kitchen--lighting' }, { category: 'home-kitchen--home-decoration' }, { category: 'electronics--speakers' }, { category: 'home-kitchen--kitchen-appliances' }],
    tips: ['Check the delivery date: items must arrive by December 31.', 'Warm, dimmable lighting changes a room more than decorations do.', 'For speakers, check battery life covers the whole evening.'],
    faq: [{ q: 'Will it arrive before New Year’s Eve?', a: 'Partner stores show their delivery date at checkout. Items sold by us can take two weeks or more, so they suit next year’s party.' }],
  },
];
export const newYearBySlug = (slug: string) => NEW_YEAR_COLLECTIONS.find((g) => g.slug === slug);
