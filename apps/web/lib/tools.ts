/**
 * The 40 free tools from spec S13. `status` is honest:
 *  - live: works now with user inputs only
 *  - catalogue: works now against the real catalogue (results appear as products are approved)
 *  - planned: not built yet; shown without a link so there is no dead button
 *  - awaiting: built as far as possible but needs an external source (reason shown, no link)
 */
export type ToolStatus = 'live' | 'catalogue' | 'planned' | 'awaiting';
export interface ToolDef { n: number; slug: string; name: string; blurb: string; status: ToolStatus; href?: string; preset?: { q?: string; category?: string }; awaiting?: string }

export const TOOLS: ToolDef[] = [
  { n: 1, slug: 'product-comparison', name: 'Product comparison', blurb: 'Put up to four products side by side on verified specs and current offers.', status: 'catalogue', href: '/compare' },
  { n: 2, slug: 'lowest-price', name: 'Lowest available price finder', blurb: 'Find the cheapest current offer for a product.', status: 'catalogue', preset: {} },
  { n: 3, slug: 'price-history', name: 'Price history checker', blurb: 'See how a product’s price changed over time.', status: 'catalogue', href: '/search', },
  { n: 4, slug: 'price-drop-alert', name: 'Price-drop alert', blurb: 'Get an email when a price falls below your target.', status: 'catalogue', href: '/search' },
  { n: 5, slug: 'laptop-selector', name: 'Laptop selector', blurb: 'Answer two questions, get the specs you need and matching laptops.', status: 'catalogue', preset: { category: 'electronics--laptops' } },
  { n: 6, slug: 'smartphone-comparison', name: 'Smartphone comparison', blurb: 'Compare phones on price and specs.', status: 'catalogue', preset: { category: 'electronics--smartphones' } },
  { n: 7, slug: 'pc-builder', name: 'Desktop PC build checker', blurb: 'Check sockets, memory, case fit and power supply for your parts.', status: 'live' },
  { n: 8, slug: 'gaming-pc-budget', name: 'Gaming PC budget calculator', blurb: 'Split a budget sensibly across PC parts.', status: 'live' },
  { n: 9, slug: 'software-recommender', name: 'Software cost & recommendations', blurb: 'True yearly cost for your team, with matching software.', status: 'catalogue', preset: { category: 'software-saas' } },
  { n: 10, slug: 'hosting-cost', name: 'Website hosting cost calculator', blurb: 'True yearly cost including renewals and add-ons.', status: 'live' },
  { n: 11, slug: 'ai-subscription-comparison', name: 'AI subscription comparison', blurb: 'Compare AI tool plans.', status: 'awaiting', awaiting: 'AI plan prices from the providers in our catalogue' },
  { n: 12, slug: 'review-summariser', name: 'Authorised review summariser', blurb: 'Summaries of reviews we are licensed to use.', status: 'awaiting', awaiting: 'a licensed review source' },
  { n: 13, slug: 'cheaper-alternative', name: 'Cheaper alternative finder', blurb: 'Find lower-priced options for what you want.', status: 'catalogue', preset: {} },
  { n: 14, slug: 'gift-finder', name: 'Gift recommendation engine', blurb: 'Gift ideas by person, occasion and budget.', status: 'catalogue', preset: { category: 'gifts-personalised' } },
  { n: 15, slug: 'assistant', name: 'AI shopping assistant', blurb: 'Ask in plain words; answers come from our real catalogue.', status: 'catalogue', href: '/assistant' },
  { n: 16, slug: 'coupons', name: 'Coupon discovery', blurb: 'Valid coupons from approved affiliate networks.', status: 'awaiting', awaiting: 'approved affiliate networks with voucher feeds' },
  { n: 17, slug: 'compatibility', name: 'Product compatibility checker', blurb: 'Will this charger or memory upgrade work with your device?', status: 'live' },
  { n: 18, slug: 'subscription-optimiser', name: 'Subscription cost optimiser', blurb: 'See what your subscriptions really cost per year.', status: 'live' },
  { n: 19, slug: 'home-office-planner', name: 'Home office setup planner', blurb: 'Plan a desk setup within budget.', status: 'live' },
  { n: 20, slug: 'packing-list', name: 'Travel packing list generator', blurb: 'A packing list for your trip length and climate.', status: 'live' },
  { n: 21, slug: 'appliance-running-cost', name: 'Appliance running cost calculator', blurb: 'What an appliance costs to run per month and year.', status: 'live' },
  { n: 22, slug: 'ac-capacity', name: 'Air conditioner capacity estimator', blurb: 'Rough AC size for your room.', status: 'live' },
  { n: 23, slug: 'tv-size', name: 'Television size calculator', blurb: 'Best screen size for your viewing distance.', status: 'live' },
  { n: 24, slug: 'lens-compatibility', name: 'Camera lens compatibility checker', blurb: 'Which lens mounts fit your camera.', status: 'live' },
  { n: 25, slug: 'business-software-cost', name: 'Business software cost calculator', blurb: 'Per-seat software cost for your team.', status: 'live' },
  { n: 26, slug: 'currency', name: 'Currency conversion calculator', blurb: 'Convert prices using rates you enter or our stored rates.', status: 'live' },
  { n: 27, slug: 'tco', name: 'Total ownership cost calculator', blurb: 'Purchase plus running, upkeep and resale.', status: 'live' },
  { n: 28, slug: 'value-score', name: 'Product value score calculator', blurb: 'Score options on what matters to you.', status: 'live' },
  { n: 29, slug: 'templates', name: 'PDF and template discovery', blurb: 'Licensed templates, planners and documents.', status: 'catalogue', preset: { category: 'digital-products' } },
  { n: 30, slug: 'automation-savings', name: 'Business automation savings calculator', blurb: 'Hours and money saved by automating a task.', status: 'live' },
  { n: 31, slug: 'software-stack-cost', name: 'Software stack cost calculator', blurb: 'Total monthly and yearly cost of your tools.', status: 'live' },
  { n: 32, slug: 'website-dev-cost', name: 'Website development cost calculator', blurb: 'Estimate build cost from pages, features and rate.', status: 'live' },
  { n: 33, slug: 'laptop-upgrade', name: 'Laptop upgrade recommendation', blurb: 'Upgrade parts or replace? A quick check.', status: 'live' },
  { n: 34, slug: 'component-prices', name: 'Computer component price comparison', blurb: 'Compare prices for PC parts.', status: 'catalogue', preset: { category: 'electronics--computer-components' } },
  { n: 35, slug: 'business-equipment-budget', name: 'Business equipment budget planner', blurb: 'Plan equipment spend per employee.', status: 'live' },
  { n: 36, slug: 'travel-equipment-budget', name: 'Travel equipment budget calculator', blurb: 'Budget luggage and travel gear.', status: 'live' },
  { n: 37, slug: 'course-comparison', name: 'Online course comparison', blurb: 'Compare courses on price and format.', status: 'catalogue', preset: { category: 'education' } },
  { n: 38, slug: 'renewal-reminder', name: 'Subscription renewal reminder', blurb: 'Add renewal reminders to your own calendar before you get charged.', status: 'live' },
  { n: 39, slug: 'shopping-budget', name: 'Shopping budget planner', blurb: 'Split a shopping budget across a list.', status: 'live' },
  { n: 40, slug: 'ai-tool-wizard', name: 'AI tool selection wizard', blurb: 'Find AI tools for your task.', status: 'awaiting', awaiting: 'AI tools listed in our catalogue' },
];

export function toolHref(t: ToolDef): string | null {
  if (t.status === 'planned' || t.status === 'awaiting') return null;
  return t.href ?? `/tools/${t.slug}`;
}
