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

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
