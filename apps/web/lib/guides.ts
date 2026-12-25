/**
 * Buying guides (S16 content, launch SEO). Evergreen, evidence-based advice that
 * links to the free tools and categories. Rules:
 *  - No invented products, prices, test results, ratings or reviews.
 *  - Figures are formulas or published rules of thumb, with the source named.
 *  - Every guide says when it was last reviewed and who wrote it (the team, no personas).
 */
export interface GuideSection { h: string; p: string[]; list?: string[] }
export interface Guide {
  slug: string;
  title: string;
  /** Meta description, ≤ 160 chars. */
  description: string;
  /** The search question the guide answers, shown as the lead. */
  answer: string;
  category: string; // category slug from @gacp/core CATEGORIES
  tools: string[]; // tool slugs from lib/tools
  reviewed: string; // ISO date
  sections: GuideSection[];
  faq: { q: string; a: string }[];
  /** Optional call to action shown after the short answer (B2B sourcing guides send buyers to the quote request form). */
  cta?: { text: string; label: string; href: string };
}

const REVIEWED = '2026-12-14';

export const GUIDES: Guide[] = [
  {
    slug: 'what-size-air-conditioner-do-i-need',
    title: 'What size air conditioner do I need? Room size to BTU and tons',
    description: 'Work out AC capacity from your room size: BTU per square foot, tons, and the adjustments for sun, people and kitchens. Free calculator included.',
    answer: 'Start with about 20 BTU per hour for every square foot of floor (ENERGY STAR’s rule of thumb), then adjust for sun, people and heat sources. One ton of cooling is 12,000 BTU per hour, so a 150 sq ft room needs roughly 3,000 BTU before adjustments, and about 0.25 to 0.5 tons once sun and occupants are added.',
    category: 'home-kitchen',
    tools: ['ac-capacity', 'appliance-running-cost', 'tco'],
    reviewed: REVIEWED,
    sections: [
      { h: 'The basic rule', p: [
        'Measure the floor: length × width. Multiply by 20 to get a starting figure in BTU per hour. Divide by 12,000 to convert to tons, the unit most sellers in India and the Middle East use.',
        'ENERGY STAR publishes a room-size chart built on the same idea. A few of its steps: 100–150 sq ft needs about 5,000 BTU/h, 250–300 sq ft about 7,000, 450–550 sq ft about 12,000 (1 ton), and 700–1,000 sq ft about 18,000 (1.5 tons). The chart rounds up because small window units start at 5,000 BTU/h.',
      ] },
      { h: 'Adjust for your room', p: ['The same guidance suggests these changes to the starting figure:'], list: [
        'Very sunny room: add 10%.',
        'Heavily shaded room: subtract 10%.',
        'More than two people use the room regularly: add 600 BTU/h for each extra person.',
        'The unit cools a kitchen: add 4,000 BTU/h.',
      ] },
      { h: 'Hot climates and top floors', p: [
        'Rules of thumb assume moderate outdoor temperatures and reasonable insulation. In places where summer days pass 40 °C, on top floors under a concrete roof, or in rooms with large west-facing windows, installers commonly choose one size up. If you are between two sizes in those conditions, ask an installer to check the room before you buy.',
        'An oversized unit is not better: it cools the air quickly but switches off before it removes humidity, so the room feels clammy. An undersized one runs flat out and never reaches the set temperature.',
      ] },
      { h: 'Running cost matters as much as price', p: [
        'Check the efficiency label for your country: the BEE star label in India, the EU energy label in Europe, and the EnergyGuide or SEER2 rating in the US. Inverter models vary compressor speed instead of switching on and off, which usually lowers running cost when the unit runs for many hours a day.',
        'Use the appliance running cost calculator with the wattage on the label and the rate on your electricity bill, then the total ownership cost calculator to compare a cheaper unit against a more efficient one over five or more years.',
      ] },
    ],
    faq: [
      { q: 'How many BTU is 1 ton of AC?', a: '12,000 BTU per hour. A 1.5 ton unit is 18,000 BTU/h and a 2 ton unit is 24,000 BTU/h.' },
      { q: 'Is a 1.5 ton AC enough for a 150 sq ft room?', a: 'By the 20 BTU per sq ft rule a 150 sq ft room needs around 3,000 to 5,000 BTU/h, well under 1.5 tons. In very hot climates or on a top floor, 1 ton is a common choice; 1.5 tons is usually more than the room needs.' },
      { q: 'Does ceiling height change the size?', a: 'Yes. The rule assumes a ceiling of about 8 ft (2.4 m). For higher ceilings, increase the estimate in proportion to the extra height.' },
    ],
  },
  {
    slug: 'what-size-tv-for-viewing-distance',
    title: 'What size TV should I buy for my viewing distance?',
    description: 'Pick a TV size from how far you sit: the 30° and 40° viewing-angle rules, a quick multiplier, and when 4K lets you sit closer.',
    answer: 'Multiply your viewing distance by about 0.6 for a comfortable picture (the 30° SMPTE guideline) or by about 0.84 for a cinema-like one (the 40° THX guideline). At 2.5 m (98 in) that is roughly a 60-inch TV for everyday viewing, or about 82 inches for films.',
    category: 'electronics',
    tools: ['tv-size', 'appliance-running-cost'],
    reviewed: REVIEWED,
    sections: [
      { h: 'Two standards, one idea', p: [
        'Both rules are about how much of your field of view the screen fills. SMPTE recommends at least 30 degrees for comfortable viewing; THX recommends about 40 degrees for a cinema feel. For a 16:9 screen, the diagonal is roughly 0.61 × distance at 30° and 0.84 × distance at 40°.',
      ], list: [
        'Sitting 2 m (79 in) away: about 48" comfortable, 66" cinematic.',
        'Sitting 2.5 m (98 in) away: about 60" comfortable, 82" cinematic.',
        'Sitting 3 m (118 in) away: about 72" comfortable, 99" cinematic.',
      ] },
      { h: 'Resolution decides how close you can sit', p: [
        'On a 1080p screen, sitting too close makes individual pixels visible. 4K has four times as many pixels, so you can sit at the cinematic distance without seeing them. For most living rooms today, a 4K set sized between the two figures above is a sensible choice.',
      ] },
      { h: 'Check the space, not just the distance', p: [
        'Measure the wall or stand width: a 65" TV is about 1.45 m wide without its stand. Check the stand’s footprint if you are not wall-mounting, and the VESA mount pattern if you are. Bigger panels also use more power; the running cost calculator turns the label’s wattage into a yearly cost.',
      ] },
    ],
    faq: [
      { q: 'What size TV for a 10 ft viewing distance?', a: '10 ft is 120 in, so about 74" for comfortable viewing and about 100" for a cinema-like picture.' },
      { q: 'Is a bigger TV always better?', a: 'Not if you sit close to a lower-resolution screen or the panel overpowers the room. Stay between the 30° and 40° figures for your distance.' },
    ],
  },
  {
    slug: 'how-to-choose-a-laptop',
    title: 'How to choose a laptop: the specs that matter for your use',
    description: 'Processor, RAM, storage, graphics and weight explained by use: study, office, coding, video editing and gaming. Free laptop selector included.',
    answer: 'Decide what you will do most, then buy the RAM and storage for that use: 8 GB and 256 GB for study and browsing, 16 GB and 512 GB for office work and coding, 32 GB and 1 TB plus a dedicated graphics card for video editing, and 16 GB, 1 TB and a dedicated card with 8 GB of video memory for gaming. Then pick the lightest model that fits how often you carry it.',
    category: 'electronics',
    tools: ['laptop-selector', 'laptop-upgrade', 'compatibility'],
    reviewed: REVIEWED,
    sections: [
      { h: 'A starting spec for each use', p: ['These are the starting points our laptop selector uses:'], list: [
        'Study and browsing: any recent 4-core processor, 8 GB RAM, 256 GB SSD, integrated graphics.',
        'Office and business: recent 6-core, 16 GB RAM, 512 GB SSD, integrated graphics.',
        'Software development: recent 8-core, 16 GB RAM (32 GB if you run containers or virtual machines), 512 GB SSD.',
        'Video and photo editing: recent 8-core or better, 32 GB RAM, 1 TB SSD, dedicated graphics with 8 GB of video memory.',
        'Gaming: recent 6–8 core, 16 GB RAM, 1 TB SSD, dedicated graphics with 8 GB of video memory or more.',
      ] },
      { h: 'Things spec sheets hide', p: [
        'Check whether the RAM is soldered. If it is, buy the amount you will need in three to four years, because you cannot add more later. The compatibility checker tells you whether a memory upgrade will fit a laptop that has slots.',
        'Look for an SSD, never a hard disk, as the main drive. Check the screen’s brightness (300 nits or more is comfortable indoors) and its colour coverage if you edit photos.',
        'Compare the charger: many current laptops charge over USB-C Power Delivery, which lets you share one charger across devices.',
      ] },
      { h: 'Weight and battery', p: [
        'If you carry the laptop every day, aim for under 1.5 kg and a 13–14" screen. Battery claims are measured under light use; independent reviews of the exact model are the best guide to real-world battery life.',
      ] },
      { h: 'Upgrade or replace?', p: [
        'If your current laptop is slow but less than four years old, more RAM or an SSD often fixes it for far less than a new machine. The laptop upgrade tool gives a quick recommendation from its age, memory, storage and battery health.',
      ] },
    ],
    faq: [
      { q: 'Is 8 GB RAM enough in 2026?', a: 'For browsing, documents and video calls, yes. For many browser tabs alongside office apps, coding or editing, 16 GB is the comfortable minimum.' },
      { q: 'Do I need a dedicated graphics card?', a: 'Only for gaming, 3D work, or heavy video and photo editing. Integrated graphics handle office work, study and streaming.' },
    ],
  },
  {
    slug: 'how-much-electricity-does-an-appliance-use',
    title: 'How much does an appliance cost to run? A simple electricity formula',
    description: 'Convert watts and hours into kWh and cost per month or year, with worked examples and what energy labels tell you. Free running cost calculator.',
    answer: 'Multiply the appliance’s power in watts by the hours it runs each day, divide by 1,000 to get kWh, then multiply by the price per kWh on your electricity bill. A 1,500 W heater used 4 hours a day uses 6 kWh a day, about 180 kWh a month.',
    category: 'home-kitchen',
    tools: ['appliance-running-cost', 'tco', 'ac-capacity'],
    reviewed: REVIEWED,
    sections: [
      { h: 'The formula', p: [
        'Daily energy (kWh) = watts × hours per day ÷ 1,000. Monthly cost = daily kWh × 30 × your price per kWh. Use the rate printed on your bill, including taxes and fixed charges if you want the full picture.',
      ], list: [
        '1,500 W heater, 4 h a day: 6 kWh a day, about 180 kWh a month.',
        '100 W television, 5 h a day: 0.5 kWh a day, about 15 kWh a month.',
        '10 W LED bulb, 6 h a day: 0.06 kWh a day, under 2 kWh a month.',
      ] },
      { h: 'Why the label wattage can overstate', p: [
        'Fridges, air conditioners and other appliances with compressors or thermostats switch on and off, so they draw their rated power only part of the time. For these, the yearly kWh figure on the energy label is a better guide than watts × hours.',
      ] },
      { h: 'Read the energy label', p: [
        'India’s BEE star label, the EU energy label and the US EnergyGuide label all state expected yearly consumption in kWh (the EnergyGuide also estimates a yearly cost). Compare that figure between models, then use the total ownership cost calculator to see whether paying more for an efficient model pays back over its life.',
      ] },
      { h: 'Standby power', p: [
        'Devices left on standby still draw a few watts. One device at 2 W around the clock uses about 17.5 kWh a year; several together add up. A plug-in energy meter shows real usage if you want to measure instead of estimate.',
      ] },
    ],
    faq: [
      { q: 'How many units is 1 kWh?', a: 'One unit on an electricity bill is one kilowatt-hour (kWh).' },
      { q: 'How do I find an appliance’s wattage?', a: 'Look at the rating plate on the back or base, the manual, or the energy label. If only amps are shown, multiply amps by your mains voltage for an approximate wattage.' },
    ],
  },
  {
    slug: 'web-hosting-renewal-price-true-cost',
    title: 'The true cost of web hosting: intro prices, renewals and add-ons',
    description: 'Why cheap hosting gets expensive at renewal, which add-ons you need, and how to compare plans over three years. Free hosting cost calculator.',
    answer: 'Compare hosting on its total cost over the years you will use it, not the headline monthly price. Introductory prices usually require paying for a long term upfront and rise on renewal, and the domain, email and backups are often charged separately.',
    category: 'software-saas',
    tools: ['hosting-cost', 'website-dev-cost', 'software-stack-cost'],
    reviewed: REVIEWED,
    sections: [
      { h: 'Where the cost hides', p: ['Check these lines in the provider’s terms before you buy:'], list: [
        'Renewal price: often two to four times the introductory price. It is usually in the small print next to the offer.',
        'Term: the lowest monthly figure usually needs a 24 to 48 month prepayment.',
        'Domain: frequently free for the first year only, then charged at the renewal rate.',
        'Email: some plans include mailboxes, some charge per mailbox, and some include a trial that ends.',
        'Backups and security: daily backups and malware scanning are sometimes extras.',
        'Taxes: prices may exclude VAT or GST, which is added at checkout.',
      ] },
      { h: 'Compare over three years', p: [
        'Enter the intro price, the intro term, the renewal price, the domain renewal and any add-ons into the hosting cost calculator. It shows the total and the effective monthly cost, which is the number to compare between providers.',
      ] },
      { h: 'Pick the right type of hosting', p: [
        'Shared hosting suits small sites and blogs. Managed WordPress hosting adds updates and caching for WordPress sites. A VPS gives you dedicated resources but you manage the server. If you also need a developer, the website development cost calculator helps you budget the build.',
      ] },
    ],
    faq: [
      { q: 'Is free SSL enough?', a: 'For most sites, yes. Free certificates (for example from Let’s Encrypt) give the same encryption as paid domain-validated certificates.' },
      { q: 'Can I switch host at renewal?', a: 'Usually, yes. Many hosts offer free migration; check that you can export your files, databases and email before your term ends.' },
    ],
  },
  {
    slug: 'how-to-tell-if-an-online-deal-is-real',
    title: 'How to tell if an online deal is really a good price',
    description: 'Check price history, the total landed cost, the seller and the return policy before you buy. A short checklist for spotting fake discounts.',
    answer: 'A discount is only real if the price is lower than what the item has actually sold for recently, across sellers, once delivery, taxes and duties are added. Check the price history, compare the same model across sellers, and confirm the seller and return policy before you buy.',
    category: 'electronics',
    tools: ['lowest-price', 'price-history', 'price-drop-alert', 'currency'],
    reviewed: REVIEWED,
    sections: [
      { h: 'A five-point checklist', p: [], list: [
        'Price history: a “50% off” label means little if the item normally sells at the discounted price. Look at the last few months of prices.',
        'Same model, other sellers: model numbers differ between regions and years; compare the exact model.',
        'Landed cost: add delivery, taxes and, for cross-border orders, import duties. The currency calculator helps convert prices with the rate you choose.',
        'Seller: check who actually sells and ships the item, their rating, and whether they are an authorised reseller for warranty purposes.',
        'Returns and warranty: a cheaper price with no returns or no local warranty can cost more if something goes wrong.',
      ] },
      { h: 'Let the price come to you', p: [
        'If you are not in a hurry, set a price-drop alert at the price you are happy to pay. You get an email when an offer we track falls below it, and you can unsubscribe at any time.',
      ] },
      { h: 'How BuySense shows prices', p: [
        'Every offer on BuySense shows when its price was last checked, and prices can change after that time. Some links are affiliate links: we may earn a commission at no extra cost to you, and commission never changes how we rank products.',
      ] },
    ],
    faq: [
      { q: 'What is the list price or MRP?', a: 'It is the maximum or suggested retail price. Many items sell below it all the time, so a discount from MRP is not the same as a good deal.' },
      { q: 'Are coupon sites reliable?', a: 'Only codes from the retailer or an approved affiliate network are reliably valid. Many listed codes are expired or never worked.' },
    ],
  },
  {
    slug: 'christmas-2026-shipping-deadlines',
    title: 'Christmas 2026 shipping deadlines: last day to order or ship in the US',
    description: 'Last ship dates for Christmas 2026 by USPS, UPS and FedEx service, plus what to do if you miss them: digital gifts, gift cards and store pickup.',
    answer: 'For delivery before Christmas in the contiguous US, the published 2026 cut-offs are: USPS Ground Advantage 17 Dec, Priority Mail 18 Dec, Priority Mail Express 19 Dec; UPS 3 Day Select 21 Dec, 2nd Day Air 22 Dec, Next Day Air 23 Dec; FedEx Express Saver 21 Dec, 2Day 22 Dec, Overnight 23 Dec. Ground services vary by route. None of these dates is a guarantee, so order earlier if you can.',
    category: 'gifts-personalised',
    tools: ['gift-finder', 'shopping-budget', 'price-history'],
    reviewed: '2026-12-15',
    sections: [
      { h: 'Last ship dates by carrier (contiguous US)', p: [
        'These are the dates the carriers published for 2026, as reported by Shippo and CBS News in December 2026. They are the last day to hand a parcel to the carrier, not the last day to order from a shop: most online stores need one or two extra days to pack an order.',
      ], list: [
        'USPS Ground Advantage: 17 December.',
        'USPS Priority Mail: 18 December.',
        'USPS Priority Mail Express: 19 December.',
        'UPS Ground and FedEx Ground / Home Delivery: depends on the route; FedEx lists cut-offs from 17 to 23 December. Check the carrier’s transit-time tool with both ZIP codes.',
        'UPS 3 Day Select and FedEx Express Saver: 21 December.',
        'UPS 2nd Day Air and FedEx 2Day: 22 December.',
        'UPS Next Day Air and FedEx Overnight: 23 December, for delivery on Christmas Eve.',
        'All three carriers are closed on Christmas Day.',
      ] },
      { h: 'Ordering online? Count back from the shop’s date', p: [
        'Big retailers publish their own “order by” dates for Christmas delivery, and these change with stock and your address. Read the delivery estimate at checkout for your ZIP code rather than a general list, and screenshot it in case the parcel is late.',
        'Items shipped from overseas sellers or dropshipping warehouses abroad often take one to three weeks. If a listing does not show a delivery date before 24 December, assume it will not arrive in time.',
      ] },
      { h: 'Missed the deadline? Gifts that still arrive', p: ['These arrive instantly or can be collected the same day:'], list: [
        'Gift cards and e-gift cards from the store the person already likes.',
        'Digital subscriptions: streaming, music, audiobooks, learning platforms, software.',
        'Experiences: tickets, classes, memberships, with a printed card to open on the day.',
        'Buy online, pick up in store, where the retailer offers it for your area.',
      ] },
      { h: 'How BuySense can help', p: [
        'Our Christmas gift guides group ideas by budget, and the last-minute digital gifts page lists gifts that need no shipping. Prices on BuySense show when they were last checked. Some links are affiliate links: we may earn a commission at no extra cost to you, and it never changes our rankings.',
      ] },
    ],
    faq: [
      { q: 'What is the last day to ship with USPS for Christmas 2026?', a: 'Priority Mail Express on 19 December is the last USPS option for delivery before Christmas in the contiguous US; Ground Advantage is 17 December and Priority Mail 18 December. Alaska, Hawaii, APO/FPO and international mail have earlier dates.' },
      { q: 'Can I still get a gift delivered on Christmas Eve?', a: 'UPS Next Day Air and FedEx Overnight shipped on 23 December are scheduled for 24 December delivery. It costs more, and dates are not guaranteed in peak season.' },
      { q: 'Does anyone deliver on Christmas Day?', a: 'USPS, UPS and FedEx are closed on 25 December. A digital gift or gift card is the safest option if you are late.' },
    ],
  },
  {
    slug: 'secret-santa-and-white-elephant-rules',
    title: 'Secret Santa vs White Elephant: rules, budgets and gift ideas',
    description: 'How Secret Santa and White Elephant gift exchanges work, how to set a fair budget, and gift ideas that suit a group, with last-minute digital options.',
    answer: 'In Secret Santa each person secretly draws one name and buys a gift for that person. In White Elephant (also called Yankee Swap) everyone brings one wrapped gift to a shared pile, and players take turns either opening a new gift or stealing one already opened. Agree a spending limit before anyone shops, and choose gifts that suit almost anyone in the group.',
    category: 'gifts-personalised',
    tools: ['gift-finder', 'shopping-budget', 'price-history'],
    reviewed: '2026-12-16',
    sections: [
      { h: 'Secret Santa in five steps', p: [], list: [
        'Agree the budget, the date and whether gifts are opened together or handed over privately.',
        'Draw names: paper slips in a hat, or a free online name-drawing tool so remote players can join.',
        'Allow a short wish list or a “no thanks” list (allergies, no alcohol, no clutter) so the buyer has something to go on.',
        'Keep the draw secret until the gifts are opened; the reveal is part of the fun.',
        'Set a back-up plan for anyone who cannot shop in time: a gift card or digital gift at the same value.',
      ] },
      { h: 'White Elephant rules', p: [
        'Everyone brings one wrapped gift within the agreed budget. Players draw numbers to set the order. Player one opens a gift from the pile. Each next player either opens a new gift or steals an opened one; whoever is stolen from opens a new gift or steals from someone else.',
        'Common house rules keep it moving: a gift can only be stolen two or three times, you cannot steal back the gift just taken from you, and the first player gets a final chance to swap at the end.',
      ] },
      { h: 'How to set the budget', p: [
        'Pick one number everyone can afford without explaining why, and treat it as a limit rather than a target. Office groups usually keep it lower than family groups. State whether tax and shipping are included, and whether handmade or second-hand gifts are welcome.',
        'Our shopping budget calculator helps split one total across several gifts if you are buying for more than one exchange.',
      ] },
      { h: 'Gifts that suit a group', p: ['Ideas that work for most people, whatever the budget:'], list: [
        'Consumables: good coffee, tea, hot chocolate or snacks (check allergies).',
        'Cosy basics: socks, a throw blanket, a mug.',
        'Small tech: a charging cable, a power bank, a phone stand.',
        'Games: a card or party game the group can play on the day.',
        'For White Elephant, something everyone wants to steal beats a joke gift nobody keeps.',
      ] },
      { h: 'Running late?', p: [
        'Check the carrier cut-offs in our Christmas shipping deadlines guide. If a parcel will not arrive in time, an e-gift card or digital subscription at the agreed value is fair and arrives instantly. Our Christmas guides group ideas under $25, under $50 and under $100.',
        'Some links on BuySense are affiliate links: we may earn a commission at no extra cost to you, and it never changes our rankings.',
      ] },
    ],
    faq: [
      { q: 'What is the difference between Secret Santa and White Elephant?', a: 'Secret Santa pairs each giver with one named recipient. White Elephant pools all gifts and lets players open or steal, so you do not know who will end up with your gift.' },
      { q: 'Is a gift card acceptable for Secret Santa?', a: 'Usually yes, especially if it is for a shop the person likes. Agree it in advance if your group prefers physical gifts.' },
      { q: 'How many times can a gift be stolen in White Elephant?', a: 'There is no official rule. Many groups allow two or three steals per gift so the game ends in reasonable time.' },
    ],
  },
  {
    slug: 'christmas-gifts-for-coworkers-under-25',
    title: 'Christmas gifts for coworkers under $25: ideas and office etiquette',
    description: 'Office-safe Christmas gift ideas for coworkers under $25, how much to spend on a boss or team, and quick options that still arrive before December 25.',
    answer: 'For coworkers, $10 to $25 is the usual range in US offices. Pick something useful or consumable that suits almost anyone: a good mug, quality coffee or tea, a desk plant, a notebook, or a warm pair of socks. Avoid anything personal (perfume, clothing sizes, alcohol unless you know the office allows it), and keep gifts to a boss modest or give one from the whole team.',
    category: 'gifts-personalised',
    tools: ['gift-finder', 'shopping-budget', 'price-history'],
    reviewed: '2026-12-16',
    sections: [
      { h: 'How much to spend', p: [
        'Most offices settle on a shared limit, often $15, $20 or $25. If there is no rule, stay near the low end so nobody feels pressure to match you.',
        'Gifts usually flow down or across, not up. If you want to thank a manager, a card or a small group gift from the team is the safer choice than a personal present.',
        'Use the shopping budget planner to split a fixed amount across several coworkers before you start buying.',
      ] },
      { h: 'Gift ideas that suit almost anyone', p: ['Things people use up or keep on their desk work best:'], list: [
        'A good ceramic mug, alone or with a bag of coffee or tea.',
        'A small desk plant, a terrarium or a succulent in a neat pot.',
        'A hardcover notebook or a planner for the new year.',
        'Warm, fun socks or a soft beanie (no sizing worries).',
        'A phone stand, a cable organiser or a spare charging cable.',
        'Hot chocolate, quality chocolate or a small snack box.',
        'A tote bag for lunches and errands.',
      ] },
      { h: 'Things to avoid at work', p: [
        'Skip anything personal or that needs a size: perfume, jewellery, clothing other than socks or hats. Check before giving alcohol, since many workplaces discourage it.',
        'Avoid joke gifts that could embarrass someone in front of colleagues. Save those for a White Elephant game where everyone knows the rules.',
      ] },
      { h: 'If you are running out of time', p: [
        'For physical gifts in the US, USPS Ground Advantage needs to ship by about December 17 and Priority Mail by December 18 to arrive before Christmas. Faster services run to December 21 to 23 at a higher price. See our Christmas 2026 shipping deadlines guide for the full list.',
        'After that, a digital gift card, an app or streaming subscription, or an online class arrives instantly. Print a nice card to hand over in person.',
      ] },
      { h: 'Where to look on BuySense', p: [
        'Our stocking stuffers under $25 and gifts under $50 collections list items with prices and delivery estimates, and the gift finder narrows ideas by budget and interest. Some links are affiliate links, and we may earn a commission at no extra cost to you. BuySense-branded items such as our mug and tote ship from our print partners; their pages show the US delivery estimate before you buy.',
      ] },
    ],
    faq: [
      { q: 'How much should I spend on a coworker for Christmas?', a: 'Between $10 and $25 is typical in US offices. Follow any limit your team has set, and stay near the low end if there is none.' },
      { q: 'Should I buy my boss a Christmas gift?', a: 'It is not expected. A card, or a small gift from the whole team, is the usual choice.' },
      { q: 'What is a good gift for a coworker I do not know well?', a: 'Something consumable or useful for a desk: coffee or tea, chocolate, a mug, a notebook or a small plant.' },
    ],
  },
  {
    slug: 'christmas-gifts-for-teens-under-50',
    title: 'Christmas gifts for teens under $50: ideas they will actually use',
    description: 'Christmas gift ideas for teenagers under $50, grouped by interest, plus how to pick when you are unsure and options that still arrive in time.',
    answer: 'For teens, gifts that fit a hobby or daily routine beat generic presents. Under $50, good picks include wireless earbuds or a phone accessory, a hoodie or beanie in their style, a book or game in a series they already like, a small instant camera film pack, skincare or room decor such as LED strip lights. When unsure, a gift card for a store or app they already use is the safe choice.',
    category: 'gifts-personalised',
    tools: ['gift-finder', 'shopping-budget', 'price-history'],
    reviewed: '2026-12-17',
    sections: [
      { h: 'Pick by interest', p: ['Start from what they already spend time on:'], list: [
        'Music and phones: wireless earbuds, a phone stand, a portable charger, a fun phone case.',
        'Gaming: a gift card for their platform, a controller grip or charging dock, a gaming headset stand.',
        'Room and style: LED strip lights, a small plant, a cosy blanket, a hoodie or beanie.',
        'Creative: a sketchbook and markers, an instant camera film pack, a journal.',
        'Sport and outdoors: a water bottle, a gym bag, warm gloves, a running armband.',
        'Readers: the next book in a series they like, or a book light.',
      ] },
      { h: 'If you are not sure what they like', p: [
        'Ask a parent or sibling what they use every day, or check what they already own so you do not duplicate it.',
        'Teens often prefer choosing for themselves. A gift card for a store, game platform or app they already use is not lazy; it is often the most welcome option. Pair it with a small physical treat so there is something to unwrap.',
      ] },
      { h: 'Check the price before you buy', p: [
        'Holiday prices move a lot in December. Use the price history checker to see whether a "deal" is really lower than usual, and the shopping budget planner if you are buying for several people.',
      ] },
      { h: 'Running out of time', p: [
        'USPS Ground Advantage needs to ship by about December 17 for Christmas delivery in the US, and Priority Mail by December 18. Faster services run to December 21 to 23 at a higher price; see our Christmas 2026 shipping deadlines guide. After that, digital gift cards and subscriptions arrive instantly.',
        'Our gifts under $50 and last-minute digital gifts collections list current prices; each store shows its own delivery date before you pay. Some links are affiliate links, and we may earn a commission at no extra cost to you.',
      ] },
    ],
    faq: [
      { q: 'How much should I spend on a teenager for Christmas?', a: 'There is no fixed rule. For relatives and friends, $25 to $50 is common; follow any family limit you have agreed.' },
      { q: 'Are gift cards a good gift for teens?', a: 'Yes. Many teens prefer to choose for themselves. Pick a store, app or game platform they already use.' },
      { q: 'What is a good last-minute gift for a teen?', a: 'A digital gift card or a subscription they would use, such as music or gaming, arrives instantly.' },
    ],
  },
  {
    slug: 'how-to-source-products-from-india',
    title: 'How to source products from India: a guide for overseas buyers',
    description: 'Find, check and buy from Indian suppliers: verifying GSTIN and IEC, Incoterms, payment terms, samples, inspection and comparing quotes on total landed cost.',
    answer: 'Shortlist suppliers, check that each one is a registered business (GSTIN and Import Export Code), ask every supplier to quote on the same Incoterm, order samples, agree payment terms and an inspection before shipment, then compare the quotes on total landed cost rather than unit price.',
    category: 'office-business',
    tools: ['currency', 'tco'],
    reviewed: '2026-12-17',
    sections: [
      { h: 'Why buyers look at India', p: [
        'India exports textiles and garments, home textiles, handicrafts and home decor, leather goods, jewellery, engineering and auto parts, chemicals, spices and packaged food, among much else. Many suppliers are small and medium manufacturers who also make for overseas brands, so minimum order quantities can be lower than buyers expect.',
        'Quality, lead times and paperwork vary a great deal between suppliers, so the checks below matter more than where you found the supplier.',
      ] },
      { h: 'US importers and tariffs in 2026–27', p: [
        'Many US importers are moving some sourcing from China to India or adding India as a second source. US tariff rates on Indian and Chinese goods changed several times during 2025 and 2026, so any figure you read in an article may already be out of date.',
        'Before you order, look up the current duty for your product’s HTS code in the official Harmonized Tariff Schedule (hts.usitc.gov) and check U.S. Customs and Border Protection (cbp.gov) for any extra duties that apply to the country of origin, or ask a licensed customs broker. Then put that duty into your landed-cost comparison rather than comparing unit prices.',
      ] },
      { h: 'Step 1: Shortlist and verify suppliers', p: [
        'Collect three to five suppliers for the same product. Then confirm that each is a real, registered business before you share drawings or pay anything:',
      ], list: [
        'GSTIN: the 15-character tax number on every Indian invoice. You can look it up with the public "Search Taxpayer" tool on the official GST portal, which shows the legal name, status and address.',
        'IEC (Importer Exporter Code): an Indian business needs one to export. It is issued by the Directorate General of Foreign Trade (DGFT), whose website lets you check it.',
        'Company records: registered companies can be looked up on the Ministry of Corporate Affairs (MCA) portal.',
        'Check that the names and addresses match across the GSTIN, IEC, website and bank details. A mismatch is a reason to ask questions before you pay.',
      ] },
      { h: 'Step 2: Ask for comparable quotes', p: [
        'Send every supplier the same request: product specification, quantity, packing, the Incoterm you want, destination, target delivery date and payment terms. If one supplier quotes FOB Mumbai and another quotes CIF New York, their prices are not comparable until you add freight and insurance to the first.',
        'The Incoterms 2020 rules from the International Chamber of Commerce define who pays for and carries the risk of each leg. The common ones are EXW (you collect from the factory), FOB (the supplier loads the goods on the ship at the Indian port), CIF (the supplier also pays sea freight and insurance to your port) and DDP (the supplier delivers to your door with import duties paid).',
      ] },
      { h: 'Step 3: Samples, payment and inspection', p: [
        'Order samples before a bulk order and keep one approved sample as the reference for quality. Put the specification, packing, labelling and tolerances in the purchase order.',
        'Common payment terms are a deposit (often 30%) with the balance before shipment or against shipping documents, or a letter of credit for larger orders. Pay only into a bank account in the supplier’s registered business name.',
        'For a first order, an independent pre-shipment inspection is worth the cost: the inspector checks a sample of the finished goods against your specification before the balance is paid.',
      ] },
      { h: 'Step 4: Compare on total landed cost', p: [
        'The cheapest unit price is often not the cheapest order. Total landed cost adds everything you pay until the goods reach your warehouse:',
      ], list: [
        'Product cost × quantity, plus tooling, samples and packing charges.',
        'Freight and insurance, unless the Incoterm already includes them.',
        'Import duty and taxes in your country. Duty depends on the product’s HS code and your country’s tariff, so check your customs authority’s tariff database or ask a customs broker.',
        'Customs broker, port and delivery fees.',
        'Payment costs: bank or transfer fees and the exchange rate on the day you pay.',
      ] },
      { h: 'Tools that help', p: [
        'BuySense’s free quote comparison at buysense.online/rfq/analyse takes two to five supplier quotes and works out the landed cost of each side by side; the quotes are not stored. You can also post what you need at buysense.online/business, and suppliers can list their company free at buysense.online/supplier.',
        'The currency calculator converts quotes in rupees or dollars at a rate you enter, and the total ownership cost calculator helps when a cheaper product has higher running or replacement costs.',
      ] },
    ],
    faq: [
      { q: 'Do Indian suppliers charge GST on exports?', a: 'Exports are treated as zero-rated supplies under Indian GST, so a correctly invoiced export does not carry Indian GST for the overseas buyer. Ask the supplier to confirm how they invoice exports.' },
      { q: 'What is a good first order size?', a: 'Many buyers start at or near the supplier’s minimum order quantity so they can check quality, lead time and communication before committing to larger volumes.' },
      { q: 'Which Incoterm should I ask for?', a: 'If you have your own freight forwarder, FOB is a common choice because you control the main freight leg. If you do not, CIF or DDP is simpler, but compare the freight the supplier adds against a forwarder’s quote.' },
    ],
  },
];

/**
 * B2B sourcing guides (owner 25 Dec 2026, "What about seo??"). Each answers a question a business buyer
 * searches for and ends at the quote request form. They describe how to specify and compare; they never
 * claim stock, prices, capacity or named suppliers we don't have.
 */
const B2B_REVIEWED = '2026-12-25';
const rfq = (slug: string) => `/rfq/new?utm_source=guide&utm_medium=organic&utm_campaign=guide-${slug}`;
const RFQ_TEXT = 'Post what you need, free. We start searching right away and send you what we have found within 24–48 hours; supplier quotes follow as they reply. We can’t promise a match, and you decide whether to buy.';
function b2b(g: Omit<Guide, 'reviewed' | 'cta'>): Guide {
  return { ...g, reviewed: B2B_REVIEWED, cta: { text: RFQ_TEXT, label: 'Post your requirement', href: rfq(g.slug) } };
}

const B2B_GUIDES: Guide[] = [
  b2b({
    slug: 'how-to-import-rice-from-india-in-bulk',
    title: 'How to import rice from India in bulk: grades, specs and documents',
    description: 'What to put in a bulk rice enquiry: variety, grade, broken %, moisture, packing, Incoterm and port, plus the documents and checks before you pay.',
    answer: 'Name the variety (for example 1121 basmati, Sona Masoori or IR64), the processing (raw, steam or parboiled), the broken percentage, moisture, packing, quantity in tonnes or containers, the Incoterm and your port. Check India’s current export rules for that type of rice and your own country’s import rules, then compare quotes on landed cost.',
    category: 'office-business',
    tools: ['currency', 'tco'],
    sections: [
      { h: 'Specify the rice exactly', p: ['Two quotes for “rice” are rarely comparable. Exporters price on these points, so put all of them in your enquiry:'], list: [
        'Variety: basmati (such as 1121, 1509 or Pusa) or non-basmati (such as Sona Masoori, IR64, Swarna or Ponni).',
        'Processing: raw (white), steam or parboiled, and for basmati whether it is aged.',
        'Grain and quality: average grain length, broken percentage (for example 2% or 5% max), moisture (commonly 12–14% max), damaged and discoloured grains, chalky grains and admixture.',
        'Sortex (colour-sorted) cleaning, and whether the rice must be free of foreign matter and weevils.',
        'Packing: bag type (PP woven, non-woven or jute), bag size (5, 10, 25 or 50 kg), your brand or private label, and marking.',
        'Quantity: tonnes per shipment, containers per month and how many months.',
      ] },
      { h: 'Terms that change the price', p: [
        'Ask every exporter to quote on the same Incoterm (FOB an Indian port, or CFR/CIF your port) and the same payment terms. A letter of credit, a deposit with balance against documents, and cash against documents carry different costs and risks, so put the terms you want in the enquiry.',
        'Container loads differ by bag size and density, so ask the exporter how many tonnes fit in a 20 ft container for your packing rather than assuming a figure.',
      ] },
      { h: 'Check the rules on both sides', p: [
        'India’s export policy for rice has changed several times since 2023, at times with bans, duties or minimum export prices on some types. Before you agree a price, check the current notification from the Directorate General of Foreign Trade (DGFT) for your rice type, or ask the exporter to show it.',
        'Your own country may require an import permit, a phytosanitary certificate, a certificate of origin, a fumigation certificate, lab analysis or registration of the importer or brand. Ask your customs broker or food authority which ones apply, and ask the exporter to confirm they can supply each document.',
      ] },
      { h: 'Before you pay', p: ['For a first order, buyers commonly:'], list: [
        'Ask for a sealed sample and keep it as the reference for quality.',
        'Appoint an independent inspection company to check quality, weight and packing at loading.',
        'Verify the exporter’s GSTIN and IEC (see our guide to sourcing from India) and pay only into an account in the exporter’s registered name.',
        'Compare quotes on landed cost: price, freight, insurance, duty, port charges and payment cost.',
      ] },
    ],
    faq: [
      { q: 'What is the difference between steam and parboiled rice?', a: 'Both are heat-treated before milling. Parboiled rice is soaked and steamed in the husk, which makes the grain firmer and more yellow; steam rice is a lighter treatment that keeps the grain whiter. Ask exporters which process they use, since buyers in different markets prefer different ones.' },
      { q: 'Can I ask for my own brand on the bags?', a: 'Many exporters print private-label bags, usually with a minimum quantity of bags per design. Ask for it in the enquiry, and check that your label meets your country’s food labelling rules.' },
      { q: 'How do I compare two rice quotes?', a: 'Make sure both are for the same variety, broken %, packing, Incoterm and payment terms, then add freight, duty and port costs to each. Our free quote comparison at /rfq/analyse does the landed-cost maths side by side.' },
    ],
  }),
  b2b({
    slug: 'how-to-specify-school-furniture-for-a-tender',
    title: 'How to specify school furniture for a project or tender',
    description: 'A checklist for contractors buying classroom desks, chairs, lab benches and storage: sizes by age, materials, standards, packing and installation.',
    answer: 'List every item with its quantity and the age group it is for, then give sizes, materials, finishes, the standard it must meet (for example EN 1729 in Europe), packing, delivery site and installation. Ask every manufacturer to quote against the same schedule so you can compare like with like.',
    category: 'office-business',
    tools: ['business-equipment-budget', 'tco'],
    sections: [
      { h: 'Start from the schedule of items', p: ['Turn the classroom plan into a schedule with one line per item, for example:'], list: [
        'Student desks and chairs, by age group or size mark, with quantities per size.',
        'Teacher desks, whiteboards or chalkboards, notice boards and lockers.',
        'Laboratory benches, stools, fume cupboards and storage for science rooms.',
        'Library shelving, computer tables and staff-room furniture.',
        'Spares: a small percentage of extra chairs and fittings is common on large projects.',
      ] },
      { h: 'Sizes and standards', p: [
        'Chairs and desks must suit the pupils’ height. In Europe, EN 1729 sets size marks for educational chairs and tables and safety and strength requirements; other countries and funding bodies have their own rules. Write the standard into your enquiry and ask for test reports from an accredited laboratory, not a general claim of compliance.',
        'For each item give: overall dimensions, seat and desk heights, frame material and tube thickness, top material (such as laminated board or HPL) and its thickness, edge banding, finish colour, and any requirement for stackable or nestable designs.',
      ] },
      { h: 'Packing, delivery and installation', p: [
        'Flat-packed (knock-down) furniture costs far less to ship than assembled furniture, but someone has to assemble it on site. Say which you want, who installs it, and the delivery address or port. For export, ask for the packed volume per item so you can estimate how many fit in a container.',
      ] },
      { h: 'Compare quotes properly', p: [
        'Ask every manufacturer to price your schedule line by line, on the same Incoterm, with lead time, warranty and the test reports they can provide. Then compare total delivered and installed cost, not unit price alone.',
      ] },
    ],
    faq: [
      { q: 'What is EN 1729?', a: 'A European standard for chairs and tables in educational institutions. Part 1 covers functional sizes; part 2 covers safety requirements and test methods. Check which version your tender asks for.' },
      { q: 'Should I ask for samples?', a: 'For a large order, a sample set of the main items is common, so you can check build quality and finish before bulk production. Agree who pays for samples and freight.' },
    ],
  }),
  b2b({
    slug: 'how-to-buy-led-lighting-for-a-project',
    title: 'How to buy LED lighting for a project: the specs that matter',
    description: 'Compare LED fittings for offices, roads, warehouses and sites: lumens, efficacy, CCT, CRI, IP and IK ratings, drivers, warranty and test reports.',
    answer: 'Specify light output in lumens (not watts), efficacy in lumens per watt, colour temperature (CCT), colour rendering (CRI), protection ratings (IP and IK), the driver and surge protection, the warranty, and the test reports you need, such as LM-79 photometry and LM-80 data for the LEDs. Then compare quotes on cost over the fittings’ life.',
    category: 'industrial-commercial',
    tools: ['appliance-running-cost', 'tco'],
    sections: [
      { h: 'Output and efficiency', p: [
        'Watts tell you how much power a fitting uses, not how much light it gives. Ask for the luminous flux of the complete fitting in lumens and its efficacy in lumens per watt, measured on the fitting (an LM-79 report or equivalent), not just the LED chip’s figure.',
      ] },
      { h: 'Light quality', p: [], list: [
        'Colour temperature (CCT) in kelvin: around 3000 K is warm white, 4000 K neutral and 5700–6500 K cool daylight. Offices and schools often use 4000 K.',
        'Colour rendering index (CRI or Ra): 80 is common for general lighting; ask for 90 where colour matters, such as retail or clinics.',
        'Beam angle and light distribution: ask for the photometric file (IES or LDT) so a designer can check the light levels.',
        'Flicker and glare, for offices and classrooms.',
      ] },
      { h: 'Durability and safety', p: [], list: [
        'IP rating (IEC 60529) for dust and water: for example IP65 for outdoor and wash-down areas.',
        'IK rating (IEC 62262) for impact resistance, for vandal-prone or sports areas.',
        'Driver make, power factor and surge protection (in kV) for street and flood lights.',
        'Lifetime claims, such as L70 at 50,000 hours, should be backed by LM-80 test data for the LEDs and a TM-21 projection, not a bare number.',
        'Certification your market requires, such as CE or UKCA, BIS in India, or listings required by your authority.',
      ] },
      { h: 'Compare on cost over the life', p: [
        'A cheaper fitting with lower efficacy can cost more over its life. Put the price, wattage, operating hours and your electricity rate into a running-cost comparison, and include warranty terms and the cost of replacing failed fittings.',
      ] },
    ],
    faq: [
      { q: 'How many lumens do I need?', a: 'It depends on the space and the required light level in lux. A lighting designer or the manufacturer can run a calculation from your room sizes using the photometric file; ask suppliers to include one with their quote.' },
      { q: 'What warranty is normal?', a: 'Project-grade fittings are often sold with three to five years’ warranty. Read what it covers (driver, LEDs, labour) and how claims are handled across borders.' },
    ],
  }),
  b2b({
    slug: 'how-to-specify-corrugated-boxes-for-export',
    title: 'How to specify corrugated boxes and export packaging',
    description: 'What to tell a packaging supplier: box style, inside size, ply and flute, board grade, strength tests, printing, pallets and ISPM 15 for wood.',
    answer: 'Give the box style, inside dimensions, ply and flute, paper grades or board strength (burst, ECT or BCT), the weight it must carry and how high it is stacked, printing, quantity per order and yearly use. For export pallets and crates, ask for ISPM 15 treated and marked wood, or use plastic or paper pallets.',
    category: 'industrial-commercial',
    tools: ['tco'],
    sections: [
      { h: 'The basics of a box specification', p: [], list: [
        'Style: regular slotted carton (RSC) is the most common; die-cut, telescopic and tray styles cost differently.',
        'Inside dimensions (length × width × depth) in mm, since your product goes inside.',
        'Construction: 3-ply (single wall), 5-ply (double wall) or 7-ply, and the flute (A, B, C, E or combinations such as BC).',
        'Paper: the grammage (GSM) and type of each layer (kraft or recycled), or a target board strength instead.',
        'Printing: number of colours, flexo or offset, and your artwork.',
      ] },
      { h: 'Strength: say what the box must survive', p: [
        'Suppliers can meet a strength target in different ways, so the most useful thing you can give is the job: the weight of the packed box, how many boxes are stacked on a pallet, how long they sit in a warehouse or container, and the humidity. Then ask the supplier to state the tested burst strength, edge crush test (ECT) or box compression test (BCT) they will guarantee.',
      ] },
      { h: 'Pallets and wood for export', p: [
        'Most countries require wooden pallets, crates and dunnage in international trade to meet ISPM 15: heat-treated or fumigated and stamped with the IPPC mark. Ask for it in writing, or use plastic, presswood or paper pallets, which are outside ISPM 15.',
      ] },
      { h: 'Ordering and comparing', p: [
        'Give the quantity per order and per year, because tooling and set-up costs are spread over the run. Ask for samples for a drop and stack test with your real product before the first bulk order, and compare quotes per thousand boxes delivered.',
      ] },
    ],
    faq: [
      { q: 'What is the difference between 3-ply and 5-ply?', a: 'A 3-ply board has one fluted layer between two liners; 5-ply has two fluted layers and three liners, so it is stronger and heavier. Choose by the weight and stacking the box has to take.' },
      { q: 'Do I need ISPM 15 for cardboard boxes?', a: 'No. ISPM 15 applies to wood packaging material such as pallets, crates and dunnage. Paper and cardboard packaging are outside it, though your country may have other rules.' },
    ],
  }),
  b2b({
    slug: 'what-to-do-when-a-supplier-lets-you-down',
    title: 'Supplier late or out of stock? How to find a replacement fast',
    description: 'A step-by-step plan when a supplier misses a date, stops replying or can’t deliver: what to gather, who to ask and how to compare emergency quotes.',
    answer: 'Gather the exact specification, quantity, delivery place and the real latest date first. Then ask several alternative suppliers at once with the same information, check each one quickly, and compare offers on total delivered cost and confirmed lead time, not price alone. Keep your contract rights with the original supplier in writing.',
    category: 'industrial-commercial',
    tools: ['tco'],
    sections: [
      { h: 'Step 1: Write down what you actually need', p: ['Replacement suppliers can only quote quickly if you give them everything at once:'], list: [
        'The specification, drawing or part number, material grade and any certificates required.',
        'Quantity now and over the next months.',
        'Delivery address or port, and the latest date that still works for you.',
        'Whether a close equivalent is acceptable, and who must approve it.',
      ] },
      { h: 'Step 2: Ask several suppliers at once', p: [
        'Send the same request to several possible suppliers on the same day rather than one after another. Ask each to confirm the lead time they can commit to in writing and whether stock is available now or must be produced.',
      ] },
      { h: 'Step 3: Check them quickly', p: [
        'Even in a hurry, confirm that each supplier is a registered business, ask for a recent reference or test certificate for the same item, and pay only into an account in its registered name. Fast, small first orders reduce the risk while you check quality.',
      ] },
      { h: 'Step 4: Compare and decide', p: [
        'Compare offers on total delivered cost, including air freight if speed needs it, and on the lead time each one has confirmed. A slightly higher price with a confirmed date is often cheaper than a line stoppage.',
        'Keep a record of the original supplier’s failure and your contract terms; a lawyer or your purchasing team can advise on penalties or cancellation.',
      ] },
    ],
    faq: [
      { q: 'Should I tell the new supplier it is urgent?', a: 'Yes, and give the real date. Suppliers can then tell you honestly whether they can meet it, and some will offer part shipments.' },
      { q: 'How do I avoid this next time?', a: 'Keep a second approved supplier for critical items, agree lead times and penalties in the contract, and hold a little safety stock of the parts that would stop your work.' },
    ],
  }),
];

GUIDES.push(...B2B_GUIDES);

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
