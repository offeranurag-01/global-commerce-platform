/**
 * Original introductions for the category pages (AdSense "low-value content" fix, owner 25 Dec 2026: "fix adsense").
 * Before this, a category page was only a heading, chips and product cards, which read as thin. Each intro is written
 * for its category: what the category covers on BuySense, and what to check before buying. No prices, ratings,
 * reviews, stock levels or delivery promises, and nothing that only a seller could know.
 */
export interface CategoryIntro { lead: string[]; checks: string[] }

export const CATEGORY_INTROS: Record<string, CategoryIntro> = {
  electronics: {
    lead: [
      'Electronics covers the devices people use every day, from phones, laptops and tablets to headphones, cameras, monitors, storage, networking gear and smart home products. The same model is often sold by several stores at different prices, with different warranties and return terms, so comparing before you buy is worth a few minutes.',
      'Every card here leads to a product page where you can see each offer we found and the store that sells it. Sizes, colours and storage options of one product are grouped into one card, so the list is easier to scan.',
    ],
    checks: [
      'The exact model number: small letters at the end often mean a different chip, memory or region.',
      'Plug type, voltage and network bands for your country, especially when buying from a store abroad.',
      'Who handles the warranty, the brand or the store, and for how long.',
      'Whether accessories such as the charger or cable are in the box.',
    ],
  },
  'home-kitchen': {
    lead: [
      'Home and Kitchen brings together kitchen appliances, cookware, furniture, lighting, storage, cleaning and bathroom products, and the smaller things that make a home easier to run. These are items you live with for years, so size, materials and upkeep matter as much as the price.',
      'Use the chips above to narrow the list to one kind of product. Each card opens a page with the offers we found and links to the store that sells the item.',
    ],
    checks: [
      'Measurements against the space you have, including door and stair widths for furniture.',
      'Materials and cleaning: dishwasher-safe, induction-ready, or washable covers.',
      'Power rating and plug type for appliances.',
      'Assembly, delivery and return terms for bulky items.',
    ],
  },
  'fashion-lifestyle': {
    lead: [
      "Fashion and Lifestyle covers men's and women's clothing, footwear, bags, watches, jewellery, travel accessories and luggage. Sizing differs between brands and countries, and fabric and finish are hard to judge from a photo, so the details on the store's page are worth reading closely.",
      'Colours and sizes of one product are shown as one card here. Open it to see the offers we found and go to the store that sells it.',
    ],
    checks: [
      "The store's own size chart, in the units you use (cm or inches, UK, US or EU sizes).",
      'Fabric or material and care instructions.',
      'Return and exchange terms, and who pays for return postage.',
      'For luggage, the airline size limits you need to meet.',
    ],
  },
  'beauty-personal-care': {
    lead: [
      'Beauty and Personal Care covers grooming tools, hair care, beauty accessories, personal care equipment and skincare from merchants we have approved. These products touch your skin and hair, so ingredients, safety marks and how a product is used matter more here than in most categories.',
      'We list skincare only from approved merchants. Each card leads to the offers we found and the store that sells the item.',
    ],
    checks: [
      'The full ingredient list, if you have allergies or sensitive skin.',
      'Voltage, plug and battery type for electric grooming tools.',
      'Expiry or best-before dates, and how the product should be stored.',
      'Whether opened items can be returned: many stores refuse them for hygiene reasons.',
    ],
  },
  'sports-fitness': {
    lead: [
      'Sports and Fitness covers fitness and yoga accessories, sports equipment, camping and outdoor recreation gear, cycling accessories and fitness trackers. The right choice depends on how often you train, where, and how much space you have to store the gear.',
      'Choose a subcategory above to narrow the list. Each card opens a page with the offers we found from partner stores. If you are new to a sport, a basic, well-made item is usually a better start than an advanced one you may not need yet.',
    ],
    checks: [
      'Weight limits and sizes, for example for mats, benches, bikes and helmets.',
      'Safety standards for helmets and protective gear.',
      'App and phone compatibility for trackers and smart equipment.',
      'Space needed to use and store larger equipment.',
    ],
  },
  'automobile-accessories': {
    lead: [
      'Automobile Accessories covers car and motorcycle accessories, cleaning products, interior and organisation items, vehicle electronics, and EV accessories from approved suppliers. Fit is everything here: an accessory made for one model or year may not fit another.',
      'Each card leads to the offers we found. Check the fit details on the store’s page before you buy, and keep your vehicle’s handbook nearby to compare sizes and fittings.',
    ],
    checks: [
      'Make, model and year compatibility, and left- or right-hand drive versions.',
      'Socket and voltage for anything that plugs into the vehicle (12 V or 24 V).',
      'For EV chargers and cables, the connector type and any installation needs.',
      'Local rules on dash cameras, lighting and window tints.',
    ],
  },
  'pet-products': {
    lead: [
      'Pet Products covers accessories, furniture, grooming tools, toys, travel products and personalised gifts for pets. Size, chewing habits and the materials used matter, because pets test products harder than people do.',
      'Each card opens a page with the offers we found and the store that sells the item. Measure your pet before ordering anything that has to fit, and introduce new toys and beds slowly, under supervision at first.',
    ],
    checks: [
      'Size or weight range for collars, harnesses, beds and carriers.',
      'Materials and small parts that could be chewed or swallowed.',
      'Airline or transport rules for travel carriers.',
      'Washable covers and how easy the item is to clean.',
      'For food bowls and toys, materials that are safe for animals to lick or chew.',
    ],
  },
  'office-business': {
    lead: [
      'Office and Business covers office furniture and stationery, business equipment, point-of-sale hardware, packaging, business supplies and corporate gifts. Businesses often buy in quantity, so unit price, lead time and invoicing matter alongside the product itself.',
      'For larger quantities or a custom specification, you can also post a free requirement on BuySense and we send it to suppliers we find. Include the quantity, the delivery country and the date you need the goods, so suppliers can answer properly.',
    ],
    checks: [
      'Quantity breaks and whether the store issues a business invoice with tax details.',
      'Compatibility of POS hardware with the software you use.',
      'Ergonomic adjustments and weight ratings for chairs and desks.',
      'Lead time for branded or printed corporate gifts.',
    ],
  },
  'industrial-commercial': {
    lead: [
      'Industrial and Commercial covers general industrial equipment, manufacturing and workshop products, material handling and warehouse equipment, agricultural and commercial machinery, packaging machinery and renewable energy equipment. These purchases usually depend on a technical specification, so the details matter more than the photo.',
      'Many buyers here need a quote rather than a fixed price. You can post your requirement free, with the specification, quantity and delivery country, and we look for suppliers who can meet it.',
    ],
    checks: [
      'Power supply (voltage, phase, frequency) and the plug or connection used in your country.',
      'Certificates your market needs, for example CE, UL or BIS.',
      'Spare parts, installation and after-sales service where you are.',
      'Shipping size and weight, and how the goods are packed for freight.',
    ],
  },
  'ai-products': {
    lead: [
      'AI Products and Services covers tools that use artificial intelligence to write, design, make images, video or voice, translate, code, research, answer customers, keep accounts and build websites, plus AI agents for business tasks. Most are subscriptions, and the plans differ in usage limits, features and how your data is handled.',
      'The tools listed here link to their own sites, where the current plans and prices are shown. Try the free plan or trial first where one exists, with a real task from your own work.',
    ],
    checks: [
      'Usage limits on each plan: words, images, minutes, credits or seats.',
      'How your data and uploads are stored, and whether they are used to train models.',
      'Who owns the output, and any limits on commercial use.',
      'Integrations with the tools you already use, and how easy it is to cancel.',
    ],
  },
  'software-saas': {
    lead: [
      'Software and SaaS covers business software sold as a subscription: CRM, ERP, HR, accounting, project management, email and social media marketing, website builders, hosting, domains, cloud storage, ecommerce, design, video, PDF, automation, business intelligence, collaboration and support tools. The real cost depends on the number of users and the plan you need, not only the headline price.',
      'Each listing links to the provider’s own site for current plans. Compare two or three tools on the features you will actually use before you commit.',
    ],
    checks: [
      'Price per user, and what happens to the price after the first term.',
      'Data export: can you take your data with you if you leave?',
      'Where the data is hosted, if your industry or country has rules about it.',
      'Support hours and channels, and the notice needed to cancel.',
    ],
  },
  'digital-products': {
    lead: [
      'Digital Products covers files you download and use straight away: ebooks and PDF guides, business, Excel, Word and PowerPoint templates, resume templates, planners, printables and worksheets, calculators, marketing and social media templates, website templates, original artwork, licensed fonts and stock assets, and research reports.',
      'Every digital file comes with a licence that says how you may use it. Read it before you use a file in work you sell or publish.',
    ],
    checks: [
      'The licence: personal use only, or commercial use too, and for how many projects.',
      'File format and the software needed to open or edit it.',
      'Page size (A4 or US Letter) for printables.',
      'Whether updates are included, and the refund terms for downloads.',
    ],
  },
  education: {
    lead: [
      'Education covers online courses, professional certifications, language and programming courses, business and digital marketing courses, learning platforms, educational subscriptions and books. The best course is the one you finish, so format, time needed and the level it starts from matter as much as the topic.',
      'Courses listed here link to the provider’s own page, where the syllabus, schedule and current price are shown. A free first lesson or sample module is a good way to see whether the teaching style suits you.',
    ],
    checks: [
      'The syllabus and the level it assumes you start at.',
      'Hours per week needed, and whether it is self-paced or live.',
      'Whether the certificate is recognised by employers or bodies in your field.',
      'Refund window and how long you keep access to the material.',
    ],
  },
  travel: {
    lead: [
      'Travel and Experiences covers booking platforms for hotels, flights, tours and holiday packages, travel planning services, airport transfers and travel accessories. Prices for the same trip change often and differ between sites, and the cancellation terms can matter more than a small saving.',
      'Bookings are made on the partner’s own site, under its terms. We may earn a commission when you book; you do not pay more. Keep copies of every booking confirmation in one place before you travel.',
    ],
    checks: [
      'Cancellation and change terms, and the date until which they apply.',
      'Taxes, resort fees and baggage charges that are added at the end.',
      'Visa, passport validity and entry rules for your destination.',
      'Travel insurance that covers what you plan to do.',
    ],
  },
  'professional-services': {
    lead: [
      'Professional Services covers website development, graphic design, video editing, translation, business consultancy, cloud services, marketing services, freelancing platforms and approved business service providers. With services, a clear brief and a written scope protect both sides.',
      'You can post what you need as a free requirement on BuySense, and we send it to providers who may fit. A good brief says what the work is for, who will use it, the deadline and your budget range.',
    ],
    checks: [
      'A written scope: what is delivered, by when, and how many revisions are included.',
      'Who owns the finished work and the source files.',
      'Payment stages, and what happens if the work is late or not accepted.',
      'Examples of similar work the provider has done.',
    ],
  },
  'gifts-personalised': {
    lead: [
      'Gifts and Personalised Products covers birthday, anniversary, wedding, festival and corporate gifts, personalised artwork and stationery, custom merchandise and photo products. Personalised items are made to order, so the time to make and send them is part of the choice.',
      'Each card opens the offers we found. For corporate gifts in quantity, you can post a free requirement with your quantity and branding needs. Check names, dates and spellings twice before you order.',
    ],
    checks: [
      'Time to make and deliver, counted back from the date you need it.',
      'Proof approval: will you see the design before it is made?',
      'Return terms: made-to-order items often cannot be returned unless faulty.',
      'Image size and quality needed for photo products.',
    ],
  },
  'garden-outdoor': {
    lead: [
      'Garden and Outdoor covers gardening tools, garden decoration, outdoor furniture, landscaping accessories and plant accessories. Weather, space and upkeep decide what lasts outdoors, so materials and finish are worth checking first.',
      'Each card leads to the offers we found from partner stores. For live plants and terrariums sent within India, see our own products page. Think about where an item will stand, how much sun and rain it gets, and how much care you can give it each week.',
    ],
    checks: [
      'Materials and finish: rust-proof metal, treated wood, UV-stable plastic.',
      'Measurements of furniture and planters against your space.',
      'Whether it can stay outside in winter or rain.',
      'For power tools, the battery system and the plug or voltage in your country.',
    ],
  },
  'hobbies-creative': {
    lead: [
      'Hobbies and Creative Products covers art supplies, craft materials, musical accessories, hobby equipment, photography products and creative software. Whether you are starting out or adding to a kit, the right choice depends on your skill level and what you already own.',
      'Each card opens a page with the offers we found. Software listings link to the provider’s own site for current plans. Buying a few good basics and adding to them later usually costs less than a large kit.',
    ],
    checks: [
      'Starter or professional grade, and whether a set covers what a first project needs.',
      'Compatibility with your instrument, camera mount or machine.',
      'Safety notes for paints, resins and tools, especially for children.',
      'For software, the system requirements and the licence type.',
    ],
  },
};

/** Words in an intro, for the test that keeps each one substantial. */
export const introWords = (i: CategoryIntro) => [...i.lead, ...i.checks].join(' ').split(/\s+/).filter(Boolean).length;
