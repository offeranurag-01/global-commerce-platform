/**
 * Reference data from the spec: categories (S4), markets (S14), affiliate
 * research candidates (S6) and supplier research candidates (S7).
 *
 * Programme/supplier names are RESEARCH CANDIDATES ONLY. Nothing here asserts a
 * programme exists, accepts India-based publishers, or pays any commission;
 * each must be verified from official sources by the discovery agents (S6.6).
 */

export interface CategorySeed {
  slug: string;
  name: string;
  scoringProfile: 'physical' | 'affiliate' | 'software' | 'digital';
  marginKey?: string;
  children: string[];
}

export const CATEGORIES: CategorySeed[] = [
  { slug: 'electronics', name: 'Electronics', scoringProfile: 'physical', marginKey: 'electronics', children: ['Smartphones', 'Mobile accessories', 'Laptops', 'Desktop computers', 'Tablets', 'Monitors', 'Computer components', 'Computer accessories', 'Printers', 'Cameras', 'Photography accessories', 'Headphones', 'Speakers', 'Smartwatches', 'Gaming accessories', 'Home entertainment', 'Networking equipment', 'Storage devices', 'Smart home products'] },
  { slug: 'home-kitchen', name: 'Home and Kitchen', scoringProfile: 'physical', marginKey: 'home', children: ['Kitchen appliances', 'Cookware', 'Furniture', 'Home decoration', 'Storage solutions', 'Cleaning accessories', 'Bathroom accessories', 'Bedroom products', 'Lighting', 'Home improvement', 'Organisation products', 'Household appliances'] },
  { slug: 'fashion-lifestyle', name: 'Fashion and Lifestyle', scoringProfile: 'physical', marginKey: 'fashion', children: ["Men's clothing", "Women's clothing", 'Footwear', 'Bags', 'Watches', 'Jewellery', 'Fashion accessories', 'Travel accessories', 'Luggage'] },
  { slug: 'beauty-personal-care', name: 'Beauty and Personal Care', scoringProfile: 'physical', marginKey: 'accessories', children: ['Grooming accessories', 'Hair care', 'Beauty accessories', 'Personal care equipment', 'Skincare products from approved merchants'] },
  { slug: 'sports-fitness', name: 'Sports and Fitness', scoringProfile: 'physical', marginKey: 'accessories', children: ['Fitness accessories', 'Yoga products', 'Sports equipment', 'Outdoor recreation', 'Camping accessories', 'Cycling accessories', 'Fitness trackers'] },
  { slug: 'automobile-accessories', name: 'Automobile Accessories', scoringProfile: 'physical', marginKey: 'accessories', children: ['Car accessories', 'Motorcycle accessories', 'Vehicle cleaning products', 'Interior accessories', 'Car organisation', 'Vehicle electronics', 'EV accessories from approved suppliers'] },
  { slug: 'pet-products', name: 'Pet Products', scoringProfile: 'physical', marginKey: 'accessories', children: ['Pet accessories', 'Pet furniture', 'Grooming accessories', 'Pet toys', 'Pet travel products', 'Personalised pet gifts'] },
  { slug: 'office-business', name: 'Office and Business', scoringProfile: 'physical', marginKey: 'home', children: ['Office furniture', 'Office stationery', 'Business equipment', 'Point-of-sale equipment', 'Packaging products', 'Business supplies', 'Commercial accessories', 'Corporate gifts'] },
  { slug: 'industrial-commercial', name: 'Industrial and Commercial', scoringProfile: 'physical', marginKey: 'industrial', children: ['General industrial equipment', 'Manufacturing accessories', 'Material handling products', 'Warehouse equipment', 'Agricultural equipment', 'Commercial machinery', 'Packaging machinery', 'Workshop products', 'Renewable energy equipment', 'Business automation products'] },
  { slug: 'ai-products', name: 'AI Products and Services', scoringProfile: 'software', children: ['AI writing tools', 'AI image generation', 'AI video generation', 'AI productivity tools', 'AI automation', 'AI coding assistants', 'AI design software', 'AI research tools', 'AI business agents', 'AI customer service', 'AI marketing tools', 'AI accounting tools', 'AI presentation tools', 'AI translation services', 'AI voice tools', 'AI website builders', 'AI education tools'] },
  { slug: 'software-saas', name: 'Software and SaaS', scoringProfile: 'software', children: ['CRM software', 'ERP software', 'HR software', 'Accounting software', 'Project management', 'Email marketing', 'Social media management', 'Website builders', 'Cloud storage', 'Hosting services', 'Domain services', 'Ecommerce software', 'Graphic design', 'Video editing', 'PDF software', 'Automation tools', 'Business intelligence', 'Collaboration software', 'Customer support software'] },
  { slug: 'digital-products', name: 'Digital Products', scoringProfile: 'digital', marginKey: 'digital_resale', children: ['PDF documents', 'Ebooks', 'Business templates', 'Excel templates', 'Word templates', 'PowerPoint templates', 'Resume templates', 'Digital planners', 'Printable products', 'Educational worksheets', 'Business calculators', 'Marketing templates', 'Social media templates', 'Website templates', 'Original digital artwork', 'Authorised stock assets', 'Presentation designs', 'Commercially licensed fonts', 'Original research reports', 'Productivity resources'] },
  { slug: 'education', name: 'Education', scoringProfile: 'affiliate', children: ['Online courses', 'Professional certifications', 'Language learning', 'Programming courses', 'Business courses', 'Digital marketing courses', 'Educational subscriptions', 'Books', 'Learning platforms', 'Professional development'] },
  { slug: 'travel', name: 'Travel and Experiences', scoringProfile: 'affiliate', children: ['Hotel referrals', 'Flight referrals', 'Travel booking platforms', 'Tour bookings', 'Travel accessories', 'Holiday packages', 'Travel planning services', 'Airport transfer referrals'] },
  { slug: 'professional-services', name: 'Professional Services', scoringProfile: 'affiliate', children: ['Website development', 'Graphic design', 'Video editing', 'Translation', 'Business consultancy', 'Cloud services', 'Freelancing platforms', 'Marketing services', 'Approved business service providers'] },
  { slug: 'gifts-personalised', name: 'Gifts and Personalised Products', scoringProfile: 'physical', marginKey: 'personalised', children: ['Birthday gifts', 'Anniversary gifts', 'Wedding gifts', 'Corporate gifts', 'Festival gifts', 'Personalised artwork', 'Custom merchandise', 'Personalised stationery', 'Photo products'] },
  { slug: 'garden-outdoor', name: 'Garden and Outdoor', scoringProfile: 'physical', marginKey: 'home', children: ['Gardening tools', 'Garden decoration', 'Outdoor furniture', 'Landscaping accessories', 'Plant accessories'] },
  { slug: 'hobbies-creative', name: 'Hobbies and Creative Products', scoringProfile: 'physical', marginKey: 'accessories', children: ['Art supplies', 'Craft materials', 'Musical accessories', 'Hobby equipment', 'Photography products', 'Creative software'] },
];

export interface CountrySeed {
  code: string;
  name: string;
  currency: string;
  languages: string[];
}

export const COUNTRIES: CountrySeed[] = [
  { code: 'US', name: 'United States', currency: 'USD', languages: ['en'] },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', languages: ['en'] },
  { code: 'CA', name: 'Canada', currency: 'CAD', languages: ['en', 'fr'] },
  { code: 'AU', name: 'Australia', currency: 'AUD', languages: ['en'] },
  { code: 'IN', name: 'India', currency: 'INR', languages: ['en', 'hi'] },
  { code: 'DE', name: 'Germany', currency: 'EUR', languages: ['de', 'en'] },
  { code: 'FR', name: 'France', currency: 'EUR', languages: ['fr'] },
  { code: 'IT', name: 'Italy', currency: 'EUR', languages: ['it'] },
  { code: 'ES', name: 'Spain', currency: 'EUR', languages: ['es'] },
  { code: 'NL', name: 'Netherlands', currency: 'EUR', languages: ['nl', 'en'] },
  { code: 'NZ', name: 'New Zealand', currency: 'NZD', languages: ['en'] },
  { code: 'SG', name: 'Singapore', currency: 'SGD', languages: ['en'] },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', languages: ['en', 'ar'] },
  { code: 'SA', name: 'Saudi Arabia', currency: 'SAR', languages: ['ar', 'en'] },
  { code: 'JP', name: 'Japan', currency: 'JPY', languages: ['ja'] },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR', languages: ['en'] },
  { code: 'IE', name: 'Ireland', currency: 'EUR', languages: ['en'] },
  { code: 'SE', name: 'Sweden', currency: 'SEK', languages: ['sv', 'en'] },
  { code: 'CH', name: 'Switzerland', currency: 'CHF', languages: ['de', 'fr', 'it'] },
  { code: 'BR', name: 'Brazil', currency: 'BRL', languages: ['pt'] },
  { code: 'MX', name: 'Mexico', currency: 'MXN', languages: ['es'] },
  { code: 'MY', name: 'Malaysia', currency: 'MYR', languages: ['en', 'ms'] },
  { code: 'ID', name: 'Indonesia', currency: 'IDR', languages: ['id'] },
  { code: 'PH', name: 'Philippines', currency: 'PHP', languages: ['en'] },
];

/** ISO 4217 minor units for the seeded currencies (JPY/IDR have 0 in practice for pricing). */
export const CURRENCY_MINOR_UNITS: Record<string, number> = {
  USD: 2, GBP: 2, CAD: 2, AUD: 2, INR: 2, EUR: 2, NZD: 2, SGD: 2, AED: 2, SAR: 2,
  JPY: 0, ZAR: 2, SEK: 2, CHF: 2, BRL: 2, MXN: 2, MYR: 2, IDR: 0, PHP: 2,
};

export type ProgrammeKind = 'network' | 'software' | 'digital' | 'travel';

export const AFFILIATE_CANDIDATES: { name: string; kind: ProgrammeKind }[] = [
  ...['Amazon Associates (regional programmes)', 'eBay Partner Network', 'Awin', 'CJ Affiliate', 'Impact', 'Rakuten Advertising', 'Admitad', 'PartnerStack', 'ClickBank', 'Digistore24', 'FlexOffers', 'Skimlinks', 'Sovrn Commerce', 'Webgains', 'Tradedoubler', 'Partnerize', 'AvantLink', 'Commission Factory', 'TradeTracker', 'Daisycon', 'Involve Asia', 'Cuelinks', 'EarnKaro'].map((name) => ({ name, kind: 'network' as const })),
  ...['HubSpot', 'Shopify', 'Hostinger', 'Semrush', 'Fiverr', 'Canva', 'GetResponse', 'ActiveCampaign', 'Freshworks', 'Zoho', 'Pipedrive', 'Notion', 'Monday.com', 'ClickUp', 'WordPress-related products', 'Website hosting providers', 'AI writing platforms', 'AI video platforms', 'AI automation platforms', 'AI design platforms', 'SaaS with recurring commissions'].map((name) => ({ name, kind: 'software' as const })),
  ...['Udemy', 'Coursera', 'Envato', 'Creative Market', 'Skillshare', 'Teachable-based programmes', 'Authorised ebook publishers', 'Digital template marketplaces', 'Digital product creators', 'Individual publishers'].map((name) => ({ name, kind: 'digital' as const })),
  ...['Booking platforms', 'Hotel affiliate networks', 'Travelpayouts', 'Trip.com', 'Agoda', 'Expedia-related programmes', 'Regional travel affiliate programmes'].map((name) => ({ name, kind: 'travel' as const })),
];

export const SUPPLIER_CANDIDATES: string[] = [
  'CJdropshipping', 'AliExpress (authorised integrations)', 'DSers', 'Zendrop', 'Spocket', 'Syncee', 'AutoDS', 'BigBuy', 'Worldwide Brands', 'SaleHoo', 'Printful', 'Printify', 'Gelato', 'Gooten', 'Prodigi', 'CustomCat', 'Local manufacturers', 'Regional distributors', 'Wholesale suppliers', 'Domestic fulfilment companies', 'Direct brand partnerships',
];

/** Supplier score factors (S7.3), equal default weights; configurable in DB. */
export const SUPPLIER_SCORE_FACTORS = [
  'productCost', 'deliveryCost', 'deliveryReliability', 'productQuality', 'customerReviews', 'replacementPolicy', 'refundPolicy', 'apiAvailability', 'inventoryAccuracy', 'packaging', 'geographicCoverage', 'trackingAvailability', 'commercialEligibility', 'productCompliance', 'profitPotential',
] as const;
