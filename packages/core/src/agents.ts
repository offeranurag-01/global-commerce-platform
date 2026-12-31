/**
 * Registry of the logical agents (spec S19) and their default schedules (S20).
 *
 * These are logical agents run by one shared orchestrator (BullMQ workers);
 * most work is deterministic code, with selective model calls. A row from this
 * registry is upserted into `agent_definitions` at boot; schedules then live in
 * the DB and are editable from the admin dashboard without code changes (S20.8).
 *
 * `requires` lists external dependencies. An agent whose requirement is unmet is
 * shown as `waiting_dependency` and activates automatically once it is met (S29.4).
 */

export type Department =
  | 'executive'
  | 'product_research'
  | 'partnership'
  | 'seo'
  | 'marketing'
  | 'customer_ops'
  | 'finance'
  | 'tech_governance';

export type Permission =
  | 'catalog:read'
  | 'catalog:write'
  | 'pricing:write'
  | 'partners:read'
  | 'partners:write'
  | 'content:write'
  | 'social:publish'
  | 'email:send'
  | 'orders:read'
  | 'orders:write'
  | 'payments:read'
  | 'payments:refund_request'
  | 'finance:read'
  | 'finance:write'
  | 'reports:write'
  | 'system:read'
  | 'system:maintain'
  | 'owner_actions:create'
  | 'web:research';

/** A requirement is either an env var that must be set, or a module flag that must be on. */
export type Requirement = { env: string } | { flag: string } | { note: string };

export interface AgentDefinition {
  code: string; // e.g. "A01"
  slug: string;
  name: string;
  department: Department;
  purpose: string;
  /** cron expression (5-field) or 'event' for queue-driven agents */
  schedule: string;
  timezone?: string;
  permissions: Permission[];
  tools: string[];
  requires: Requirement[];
  usesLlm: boolean;
  dailyCostLimitUsd: number;
  retry: { attempts: number; backoffMs: number };
  /** Financial-execution agents are isolated from research agents (S27.6). */
  financial: boolean;
}

const R3 = { attempts: 3, backoffMs: 30_000 };
const R5 = { attempts: 5, backoffMs: 60_000 };

const LLM: Requirement = { env: 'LLM_API_KEY' };

type Def = Omit<AgentDefinition, 'retry' | 'financial' | 'dailyCostLimitUsd' | 'timezone'> &
  Partial<Pick<AgentDefinition, 'retry' | 'financial' | 'dailyCostLimitUsd' | 'timezone'>>;

const d = (x: Def): AgentDefinition => ({
  retry: R3,
  financial: false,
  dailyCostLimitUsd: x.usesLlm ? 0.5 : 0,
  ...x,
});

export const AGENTS: AgentDefinition[] = [
  // EXECUTIVE
  d({ code: 'A01', slug: 'ceo', name: 'CEO Agent', department: 'executive', purpose: 'Review business performance, coordinate departments, identify problems and prioritise profitable actions.', schedule: '0 2 * * *', permissions: ['finance:read', 'catalog:read', 'system:read', 'reports:write', 'owner_actions:create'], tools: ['metrics', 'reports'], requires: [], usesLlm: true }),
  d({ code: 'A02', slug: 'coo', name: 'COO Agent', department: 'executive', purpose: 'Monitor routine operations, order workflows, supplier performance and service reliability.', schedule: '0 * * * *', permissions: ['orders:read', 'partners:read', 'system:read', 'owner_actions:create'], tools: ['metrics'], requires: [], usesLlm: false }),
  d({ code: 'A03', slug: 'cfo', name: 'CFO Agent', department: 'executive', purpose: 'Calculate revenue, expenses, contribution, approved commissions and profitability.', schedule: '30 1 * * *', permissions: ['finance:read', 'reports:write'], tools: ['ledger'], requires: [], usesLlm: false }),
  d({ code: 'A04', slug: 'cto', name: 'CTO Agent', department: 'executive', purpose: 'Monitor infrastructure, software quality, deployments and engineering tasks.', schedule: '0 */6 * * *', permissions: ['system:read', 'owner_actions:create'], tools: ['health'], requires: [], usesLlm: false }),
  d({ code: 'A05', slug: 'cmo', name: 'CMO Agent', department: 'executive', purpose: 'Coordinate marketing, customer acquisition and organic growth strategies.', schedule: '0 3 * * 1', permissions: ['content:write', 'reports:write'], tools: ['metrics'], requires: [], usesLlm: true }),

  // PRODUCT RESEARCH
  d({ code: 'A06', slug: 'product-discovery', name: 'Product Discovery', department: 'product_research', purpose: 'Discover new physical and digital products daily from authorised feeds.', schedule: '*/15 * * * *', permissions: ['catalog:write'], tools: ['feed-importer'], requires: [{ note: 'at least one authorised product feed configured' }], usesLlm: false, retry: R5 }),
  d({ code: 'A07', slug: 'trend-research', name: 'Trend Research', department: 'product_research', purpose: 'Every 6 hours: find what is working for US shoppers from real data (clicks, views, searches, feed price drops, Search Console) and hand it to discovery, featuring, posts and guides.', schedule: '0 */6 * * *', permissions: ['catalog:read', 'web:research'], tools: ['search-analytics'], requires: [], usesLlm: false }),
  d({ code: 'A08', slug: 'competitor-research', name: 'Competitor Research', department: 'product_research', purpose: 'Competitive price position from permitted data only: several partner offers for the same product and our own price history (no scraping).', schedule: '45 */2 * * *', permissions: ['catalog:read', 'web:research'], tools: ['feed-importer'], requires: [], usesLlm: false }),
  d({ code: 'A09', slug: 'product-validation', name: 'Product Validation', department: 'product_research', purpose: 'Validate product quality, availability, rights, supplier details and commercial viability.', schedule: '*/30 * * * *', permissions: ['catalog:write'], tools: ['scoring', 'compliance'], requires: [], usesLlm: false }),
  d({ code: 'A10', slug: 'product-categorisation', name: 'Product Categorisation', department: 'product_research', purpose: 'Assign accurate categories, attributes and tags.', schedule: '*/30 * * * *', permissions: ['catalog:write'], tools: ['taxonomy-rules'], requires: [], usesLlm: false }),
  d({ code: 'A11', slug: 'duplicate-detection', name: 'Duplicate Detection', department: 'product_research', purpose: 'Merge duplicate listings and maintain canonical product records.', schedule: '15 * * * *', permissions: ['catalog:write'], tools: ['dedupe'], requires: [], usesLlm: false }),
  d({ code: 'A12', slug: 'product-listing', name: 'Product Listing', department: 'product_research', purpose: 'Generate accurate, useful product listings from verified data.', schedule: '0 */2 * * *', permissions: ['catalog:write', 'content:write'], tools: ['listing-builder'], requires: [], usesLlm: false }),
  d({ code: 'A13', slug: 'product-images', name: 'Product Image Management', department: 'product_research', purpose: 'Check product image links, remove dead ones and fill alt text. Images are linked from partners, not copied (no storage needed).', schedule: '0 * * * *', permissions: ['catalog:write'], tools: ['image-pipeline'], requires: [], usesLlm: false }),
  d({ code: 'A14', slug: 'inventory-monitoring', name: 'Inventory Monitoring', department: 'product_research', purpose: 'Synchronise availability and disable stale offers.', schedule: '0 * * * *', permissions: ['catalog:write'], tools: ['feed-importer'], requires: [], usesLlm: false }),
  d({ code: 'A15', slug: 'dynamic-pricing', name: 'Dynamic Pricing', department: 'product_research', purpose: 'Monitor costs, margins and selling prices; reprice direct-sale products.', schedule: '0 */6 * * *', permissions: ['pricing:write', 'catalog:read'], tools: ['pricing-engine', 'fx'], requires: [], usesLlm: false }),

  // PARTNERSHIP
  d({ code: 'A16', slug: 'affiliate-discovery', name: 'Affiliate Discovery', department: 'partnership', purpose: 'List affiliate programmes not yet joined from the Awin and Admitad APIs we are authorised on, ranked for the target market; the owner joins under each programme terms.', schedule: '0 5 * * *', permissions: ['partners:write', 'web:research'], tools: ['web-research'], requires: [], usesLlm: false }),
  d({ code: 'A17', slug: 'affiliate-registration', name: 'Affiliate Registration', department: 'partnership', purpose: 'Owner-approved (15 Dec): auto-joins up to 5 suitable US/worldwide Admitad programmes a day through the official Admitad API, skipping any that forbid social traffic. Awin, CJ, impact.com and Amazon have no join API, so A16 lists those for the owner. Off with AUTOMATIC_APPLICATIONS_ENABLED=false.', schedule: '0 6 * * *', permissions: ['partners:write', 'owner_actions:create'], tools: ['admitad-api'], requires: [{ env: 'ADMITAD_CLIENT_ID' }, { env: 'ADMITAD_CLIENT_SECRET' }], usesLlm: false }),
  d({ code: 'A18', slug: 'affiliate-approval-monitor', name: 'Affiliate Approval Monitor', department: 'partnership', purpose: 'Every 10 minutes: reads new emails in the business mailbox (Hostinger IMAP, same login as SMTP), records buyer and supplier replies to our outreach (stopping follow-ups) and raises owner actions for partner approvals, declines and requests. Owner 22 Dec 2026: emails the owner at once for each real reply, new business RFQ and new find-it request, with the full message and a draft answer the owner sends (never sent automatically; auto-replies and our own tests skipped).', schedule: '*/15 * * * *', permissions: ['partners:write', 'owner_actions:create'], tools: ['mailbox-reader'], requires: [{ env: 'SMTP_PASSWORD' }], usesLlm: false }),
  d({ code: 'A19', slug: 'affiliate-links', name: 'Affiliate Link Management', department: 'partnership', purpose: 'Generate approved tracking links and validate them.', schedule: '0 */6 * * *', permissions: ['partners:write', 'catalog:write'], tools: ['link-builder', 'link-checker'], requires: [{ flag: 'AFFILIATE_ENABLED' }], usesLlm: false }),
  d({ code: 'A20', slug: 'supplier-discovery', name: 'Supplier Discovery', department: 'partnership', purpose: 'Daily web research, every emailable country in turn (dropship stays US for the shop), for manufacturers, distributors, wholesalers, dropship, software and digital suppliers with official APIs/feeds; saved to partner_prospects with evidence. Never signs up or calls a prospect a partner.', schedule: '0 7 * * *', permissions: ['partners:write', 'web:research'], tools: ['web-research'], requires: [LLM], usesLlm: true }),
  d({ code: 'A21', slug: 'supplier-performance', name: 'Supplier Performance', department: 'partnership', purpose: 'Monitor delivery reliability, pricing and quality; maintain supplier scores.', schedule: '0 */6 * * *', permissions: ['partners:write', 'orders:read'], tools: ['supplier-score'], requires: [{ flag: 'DROPSHIPPING_ENABLED' }], usesLlm: false }),
  d({ code: 'A22', slug: 'commission-optimisation', name: 'Commission Optimisation', department: 'partnership', purpose: 'Identify better commercial terms without affecting customer rankings.', schedule: '0 8 * * 1', permissions: ['partners:read', 'finance:read'], tools: ['metrics'], requires: [], usesLlm: false }),

  // SEO
  d({ code: 'A23', slug: 'technical-seo', name: 'Technical SEO', department: 'seo', purpose: 'Continuous technical SEO checks: canonicals, structured data, indexability, sitemaps, broken links.', schedule: '0 9 * * *', permissions: ['catalog:read', 'content:write'], tools: ['seo-audit', 'sitemap'], requires: [], usesLlm: false }),
  d({ code: 'A24', slug: 'keyword-research', name: 'Keyword Research', department: 'seo', purpose: 'Find search opportunities from real Search Console queries: page-two rankings and low click-through titles.', schedule: '0 10 * * *', permissions: ['content:write'], tools: ['search-console'], requires: [{ env: 'GOOGLE_SEARCH_CONSOLE_CREDENTIALS' }], usesLlm: false }),
  d({ code: 'A25', slug: 'content-writing', name: 'Content Writing', department: 'seo', purpose: 'Daily buying guide written only from catalogue facts; checked by A26; approved guides published (ARTICLE_AUTO_PUBLISH).', schedule: '0 11 * * *', permissions: ['content:write', 'catalog:read'], tools: ['llm', 'catalogue-retrieval'], requires: [LLM], usesLlm: true, dailyCostLimitUsd: 1 }),
  d({ code: 'A26', slug: 'content-verification', name: 'Content Verification', department: 'seo', purpose: 'Verify facts, claims, disclosures and originality before publishing.', schedule: '30 11 * * *', permissions: ['content:write', 'catalog:read'], tools: ['fact-check', 'disclosure-check'], requires: [], usesLlm: false }),
  d({ code: 'A27', slug: 'internal-linking', name: 'Internal Linking', department: 'seo', purpose: 'Create relevant navigation and content links.', schedule: '0 12 * * *', permissions: ['content:write'], tools: ['link-graph'], requires: [], usesLlm: false }),
  d({ code: 'A28', slug: 'search-performance', name: 'Search Performance', department: 'seo', purpose: 'Record daily clicks, impressions and position from Search Console; keep the sitemap submitted and report sitemap errors.', schedule: '30 2 * * *', permissions: ['reports:write'], tools: ['search-console'], requires: [{ env: 'GOOGLE_SEARCH_CONSOLE_CREDENTIALS' }], usesLlm: false }),
  d({ code: 'A29', slug: 'international-seo', name: 'International SEO', department: 'seo', purpose: 'Manage localised pages, hreflang and regional relevance.', schedule: '0 14 * * *', permissions: ['content:write'], tools: ['hreflang'], requires: [], usesLlm: false }),

  // MARKETING
  d({ code: 'A30', slug: 'social-media-manager', name: 'Social Media Manager', department: 'marketing', purpose: 'Draft daily social posts from featured products (screened, with disclosure); published automatically when the owner has switched on auto-publish, otherwise after approval.', schedule: '0 */4 * * *', permissions: ['content:write', 'owner_actions:create'], tools: ['social-scheduler'], requires: [], usesLlm: false }),
  d({ code: 'A31', slug: 'short-video', name: 'Short Video Production', department: 'marketing', purpose: 'Off on the site: owner decision 15 Dec 2026 is one vidIQ product video a day, made by Claude with the vidIQ account and listed in content/videos.json; A30 turns it into Facebook video and Instagram Reel posts.', schedule: '0 15 * * *', permissions: ['content:write'], tools: ['video-render'], requires: [{ flag: 'SOCIAL_PUBLISHING_ENABLED' }, { env: 'VIDEO_PROVIDER_KEY' }], usesLlm: true }),
  d({ code: 'A32', slug: 'youtube', name: 'YouTube Management', department: 'marketing', purpose: 'Off by owner decision 15 Dec 2026 (no YouTube).', schedule: '0 16 * * *', permissions: ['social:publish'], tools: ['youtube-api'], requires: [{ flag: 'SOCIAL_PUBLISHING_ENABLED' }, { env: 'YOUTUBE_OAUTH_REFRESH_TOKEN' }], usesLlm: false }),
  d({ code: 'A33', slug: 'meta', name: 'Instagram and Facebook', department: 'marketing', purpose: 'Publish owner-approved posts to the Facebook Page and Instagram within the daily cap.', schedule: '30 * * * *', permissions: ['social:publish'], tools: ['meta-graph-api'], requires: [{ flag: 'SOCIAL_PUBLISHING_ENABLED' }, { env: 'META_PAGE_ID' }, { env: 'META_PAGE_ACCESS_TOKEN' }], usesLlm: false }),
  d({ code: 'A34', slug: 'pinterest', name: 'Pinterest Marketing', department: 'marketing', purpose: 'Publish owner-approved product Pins within the daily cap.', schedule: '30 * * * *', permissions: ['social:publish'], tools: ['pinterest-api'], requires: [{ flag: 'SOCIAL_PUBLISHING_ENABLED' }, { env: 'PINTEREST_ACCESS_TOKEN' }, { env: 'PINTEREST_BOARD_ID' }], usesLlm: false }),
  d({ code: 'A35', slug: 'linkedin', name: 'LinkedIn Marketing', department: 'marketing', purpose: 'Off by owner decision 15 Dec 2026 (no LinkedIn for now).', schedule: '0 19 * * 1-5', permissions: ['social:publish'], tools: ['linkedin-api'], requires: [{ flag: 'SOCIAL_PUBLISHING_ENABLED' }, { env: 'LINKEDIN_ACCESS_TOKEN' }], usesLlm: false }),
  d({ code: 'A36', slug: 'email-marketing', name: 'Email Marketing', department: 'marketing', purpose: 'Draft a weekly picks email for owner approval and send approved campaigns only to double-opt-in subscribers; one-click unsubscribe.', schedule: '45 * * * *', permissions: ['email:send'], tools: ['email-provider'], requires: [{ flag: 'EMAIL_MARKETING_ENABLED' }, { env: 'SMTP_PASSWORD' }], usesLlm: false }),
  d({ code: 'A37', slug: 'partnership-marketing', name: 'Partnership Marketing', department: 'marketing', purpose: 'Supplier outreach (owner OK 17 Dec 2026; worldwide from 17 Dec): emails prospective suppliers in every region at business addresses published on their own sites, from info@buysense.online, ramp 25 to 75 a day, opt-out link + postal address, max 2 follow-ups, stops on any reply. Also weekly research of US blogs and creators open to partnerships (list for the owner only). Never calls a prospect a partner. Runs hourly 24/7 (owner 16 Dec) at :20; the free company crawler also runs at :05, :35 and :50 (22 Dec, 1,000 fresh addresses a day floor). Emails go out every day 06-22 UTC.', schedule: '0,15,30,45 * * * *', permissions: ['web:research', 'partners:write'], tools: ['web-research'], requires: [LLM], usesLlm: true }),
  d({ code: 'A38', slug: 'referrals', name: 'Referral Management', department: 'marketing', purpose: 'Owner-approved referral reward (15 Dec): friend gets 5% off a first direct-sale order (max $5); referrer gets a 5% voucher (max $5) once that order is paid and 30 days have passed without refund. Discounts never take a line below its minimum-margin price; affiliate items excluded. Also moves our own affiliates\' commissions to "due" 30 days after payment and voids refunded ones; the owner approves and makes each payout.', schedule: '0 22 * * *', permissions: ['orders:read', 'orders:write'], tools: ['referrals'], requires: [], usesLlm: false }),
  d({ code: 'A39', slug: 'advertising', name: 'Advertising Management', department: 'marketing', purpose: 'Meta traffic ads only within the owner-approved daily budget (Admin budget paid_ads_daily_inr); each ad needs owner approval; hourly spend check pauses every ad at the cap.', schedule: '15 * * * *', permissions: ['finance:read', 'owner_actions:create'], tools: ['ads-api'], requires: [{ flag: 'PAID_ADVERTISING_ENABLED' }, { env: 'META_ADS_ACCESS_TOKEN' }, { env: 'META_AD_ACCOUNT_ID' }, { env: 'META_PAGE_ID' }], usesLlm: false }),

  // CUSTOMER OPERATIONS
  d({ code: 'A40', slug: 'shopping-assistant', name: 'AI Shopping Assistant', department: 'customer_ops', purpose: 'Shopping assistant answers on the site from retrieved catalogue products only (API /assistant/answer, daily cap); works shoppers\' confirmed "find it for me" requests hourly, emailing real catalogue matches under their budget (never buys); reports usage.', schedule: '15 * * * *', permissions: ['catalog:read', 'email:send'], tools: ['catalogue-retrieval', 'llm', 'shopping-requests'], requires: [LLM], usesLlm: true, dailyCostLimitUsd: 2 }),
  d({ code: 'A41', slug: 'customer-support', name: 'Customer Support', department: 'customer_ops', purpose: 'Resolve routine enquiries using verified information; escalate the rest.', schedule: 'event', permissions: ['orders:read', 'owner_actions:create'], tools: ['kb', 'policy-drafts'], requires: [], usesLlm: false }),
  d({ code: 'A42', slug: 'order-management', name: 'Order Management', department: 'customer_ops', purpose: 'Process verified direct-sale orders and forward to suppliers.', schedule: 'event', permissions: ['orders:write'], tools: ['supplier-orders'], requires: [{ flag: 'DROPSHIPPING_ENABLED' }, { env: 'PAYPAL_CLIENT_ID' }], usesLlm: false, financial: true, retry: R5 }),
  d({ code: 'A43', slug: 'shipping', name: 'Shipping Management', department: 'customer_ops', purpose: 'Monitor supplier dispatch and tracking.', schedule: '0 * * * *', permissions: ['orders:write'], tools: ['tracking'], requires: [{ flag: 'DROPSHIPPING_ENABLED' }], usesLlm: false }),
  d({ code: 'A44', slug: 'returns', name: 'Return Management', department: 'customer_ops', purpose: 'Process authorised returns and escalation workflows.', schedule: 'event', permissions: ['orders:write', 'payments:refund_request', 'owner_actions:create'], tools: ['returns'], requires: [], usesLlm: false, financial: true }),
  d({ code: 'A45', slug: 'retention', name: 'Customer Retention', department: 'customer_ops', purpose: 'Run price alerts, back-in-stock and renewal reminders.', schedule: '*/15 * * * *', permissions: ['catalog:read', 'email:send'], tools: ['alerts'], requires: [], usesLlm: false }),
  d({ code: 'A46', slug: 'feedback', name: 'Customer Feedback', department: 'customer_ops', purpose: 'Analyse genuine feedback and identify service issues.', schedule: '0 2 * * *', permissions: ['orders:read', 'reports:write'], tools: ['feedback'], requires: [], usesLlm: false }),

  // FINANCE
  d({ code: 'A47', slug: 'commission-tracking', name: 'Commission Tracking', department: 'finance', purpose: 'Synchronise affiliate earnings and reversals from network reports.', schedule: '0 3 * * *', permissions: ['finance:write'], tools: ['network-reports'], requires: [{ flag: 'AFFILIATE_ENABLED' }, { note: 'commission report imported or network reporting API configured' }], usesLlm: false, financial: true }),
  d({ code: 'A48', slug: 'payment-reconciliation', name: 'Payment Reconciliation', department: 'finance', purpose: 'Match PayPal transactions to direct-sale orders.', schedule: '0 * * * *', permissions: ['payments:read', 'finance:write'], tools: ['paypal'], requires: [{ env: 'PAYPAL_CLIENT_ID' }], usesLlm: false, financial: true }),
  d({ code: 'A49', slug: 'profitability', name: 'Profitability Analysis', department: 'finance', purpose: 'Actual profitability per product, merchant, market and channel.', schedule: '0 4 * * *', permissions: ['finance:read', 'reports:write'], tools: ['ledger'], requires: [], usesLlm: false }),
  d({ code: 'A50', slug: 'business-intelligence', name: 'Business Intelligence', department: 'finance', purpose: 'Produce actionable business insights.', schedule: '0 5 * * 1', permissions: ['finance:read', 'reports:write'], tools: ['metrics'], requires: [], usesLlm: true }),
  d({ code: 'A51', slug: 'conversion', name: 'Conversion Optimisation', department: 'finance', purpose: 'Measure conversion and run controlled experiments.', schedule: '0 6 * * 1', permissions: ['reports:write'], tools: ['experiments'], requires: [], usesLlm: false }),

  // TECH & GOVERNANCE
  d({ code: 'A52', slug: 'website-health', name: 'Website Health Monitor', department: 'tech_governance', purpose: 'Monitor availability, performance and errors.', schedule: '*/15 * * * *', permissions: ['system:read', 'owner_actions:create'], tools: ['health'], requires: [], usesLlm: false }),
  d({ code: 'A53', slug: 'database', name: 'Database Management', department: 'tech_governance', purpose: 'Maintain data integrity and query performance.', schedule: '0 3 * * 0', permissions: ['system:maintain'], tools: ['db-maintenance'], requires: [], usesLlm: false }),
  d({ code: 'A54', slug: 'backup', name: 'Backup Management', department: 'tech_governance', purpose: 'Perform daily backups and weekly restore verification.', schedule: '0 21 * * *', permissions: ['system:maintain'], tools: ['pg_dump'], requires: [], usesLlm: false }),
  d({ code: 'A55', slug: 'security', name: 'Defensive Security', department: 'tech_governance', purpose: 'Defensive monitoring: scanner probes, blocked sources, click bursts, login and MFA lockouts, admin MFA; hourly.', schedule: '15 * * * *', permissions: ['system:read', 'owner_actions:create'], tools: ['audit-log', 'dependency-audit'], requires: [], usesLlm: false }),
  d({ code: 'A56', slug: 'compliance', name: 'Compliance Monitor', department: 'tech_governance', purpose: 'Track disclosures, licences, merchant policies and country restrictions.', schedule: '0 1 * * 0', permissions: ['catalog:read', 'owner_actions:create'], tools: ['compliance'], requires: [], usesLlm: false }),
  d({ code: 'A57', slug: 'cost-control', name: 'Cost Control', department: 'tech_governance', purpose: 'Monitor API, AI and infrastructure costs against budgets; pause non-essential work at limits.', schedule: '*/15 * * * *', permissions: ['finance:read', 'system:maintain'], tools: ['budgets'], requires: [], usesLlm: false }),
  d({ code: 'A58', slug: 'data-quality', name: 'Data Quality', department: 'tech_governance', purpose: 'Detect incorrect prices, stale information and inconsistencies.', schedule: '0 */6 * * *', permissions: ['catalog:write'], tools: ['data-quality'], requires: [], usesLlm: false }),
  d({ code: 'A59', slug: 'automation-supervisor', name: 'Automation Supervisor', department: 'tech_governance', purpose: 'Monitor all scheduled tasks and recover failed jobs.', schedule: '*/15 * * * *', permissions: ['system:maintain'], tools: ['queues'], requires: [], usesLlm: false }),
  d({ code: 'A60', slug: 'owner-reporting', name: 'Owner Reporting', department: 'tech_governance', purpose: 'Daily 08:30 IST report emailed to the owner (revenue vs target, orders, visits, clicks, ads, agents); re-runs agents whose last run failed.', schedule: '30 8 * * *', timezone: 'Asia/Kolkata', permissions: ['finance:read', 'reports:write'], tools: ['reports', 'notifier'], requires: [], usesLlm: false }),
  // Owner request 14 Dec 2026 (beyond the original 60): one agent that owns the sales target and pushes toward it.
  d({ code: 'A61', slug: 'growth', name: 'Growth Agent', department: 'executive', purpose: 'Track the owner\'s monthly revenue target (commission + margin, never GMV) and its daily pace, set data-based weekly targets (traffic, clicks, orders), feature the best-value products and deals, flag weak listings, queue SEO work and give the owner a daily action list. No spending, no posting without approval.', schedule: '15 * * * *', permissions: ['catalog:write', 'reports:write', 'owner_actions:create'], tools: ['metrics'], requires: [], usesLlm: false }),
  d({ code: 'A62', slug: 'product-finder', name: 'Product Finder', department: 'product_research', purpose: 'Owner 17 Dec 2026: when shoppers search for or request a product we do not have, look for it at CJdropshipping (US warehouse), add matches to My Products for A06 to import through the normal quality and pricing gates, and let A40 email the shoppers who asked once it is live. Never orders or pays.', schedule: '45 * * * *', permissions: ['catalog:read', 'partners:write'], tools: ['cj-product-search'], requires: [{ env: 'CJ_API_KEY' }], usesLlm: false }),
  d({ code: 'A63', slug: 'growth-research', name: 'Growth Research', department: 'marketing', purpose: 'Owner 21 Dec 2026: finds new ways to get customers and sales, for every trade. Once a day (07:20 IST) it reads our own data (searches, requests, visits, outreach replies, prospects, sign-ups, orders) and runs one creative step that proposes new, unconventional ideas beyond that data; once a week it does fresh web research on 2 topics (social networks, demand, new developments, public data, partners, AI channels, trade sectors), keeping only findings backed by a page in its search results. Demand keywords go to A37 and A62; one digest a day to the owner and the A60 email. Owner 22 Dec: hard cap USD 7 per calendar month for all its AI and web searches, checked before every call. Measures its own return and halves its daily AI limit after 7 days with no results. Ideas only: never signs up, posts, pays or emails.', schedule: '50 1 * * *', permissions: ['web:research', 'reports:write', 'owner_actions:create'], tools: ['web-research'], requires: [LLM], usesLlm: true, dailyCostLimitUsd: 1.5 }),
  d({ code: 'A64', slug: 'private-buyer-pages', name: 'Private Buyer Pages', department: 'partnership', purpose: 'Owner 29 Dec 2026: private buyers first. Once a day (09:10 IST) it reads the company purchasing, vendor and "what we buy" pages the teams listed in Admin, within robots.txt and at most once a week each, India and the world. Claude Haiku 5.5 reads each changed page; a need (item, spec, quantity, place, date) is saved only with a sentence really on the page, then matched to our supplier book. Page text is untrusted data. Never emails, signs up or contacts anyone.', schedule: '40 3 * * *', permissions: ['web:research', 'partners:read'], tools: ['web-fetch', 'llm'], requires: [LLM], usesLlm: true, dailyCostLimitUsd: 0.5 }),
];

export const AGENT_STATES = [
  'running',
  'scheduled',
  'idle',
  'waiting_dependency',
  'failed',
  'paused',
  'disabled',
] as const;
export type AgentState = (typeof AGENT_STATES)[number];

/** Returns the unmet requirements for an agent given the current environment and flags. */
export function unmetRequirements(
  agent: AgentDefinition,
  env: Record<string, string | undefined>,
  flags: Record<string, boolean>,
  notesSatisfied: Set<string> = new Set(),
): string[] {
  const unmet: string[] = [];
  for (const r of agent.requires) {
    if ('env' in r && !env[r.env]) unmet.push(`env ${r.env} not set`);
    if ('flag' in r && !flags[r.flag]) unmet.push(`${r.flag} is off`);
    if ('note' in r && !notesSatisfied.has(r.note)) unmet.push(r.note);
  }
  return unmet;
}
