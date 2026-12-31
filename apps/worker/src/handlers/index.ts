import type { AgentHandler } from '../context.js';
import * as op from './operations.js';
import * as fin from './finance.js';
import * as disc from './discovery.js';
import * as partners from './partners.js';
import * as insights from './insights.js';
import * as content from './content.js';
import * as ful from './fulfilment.js';
import * as growthMod from './growth.js';
import * as mkt from './marketing.js';
import * as idle from './idle.js';
import * as search from './search.js';
import * as ai from './ai.js';
import * as apps from './applications.js';
import * as referrals from './referrals.js';
import * as finder from './finder.js';
import * as research from './growth-research.js';
import * as privatePages from './private-pages.js';

/**
 * Agent code → implemented handler. An agent with no entry here is NOT faked:
 * the orchestrator marks it `disabled` with the reason "handler not implemented
 * yet", and it shows that way on the dashboard until a real handler lands.
 */
export const HANDLERS: Record<string, AgentHandler> = {
  A01: fin.ceo,
  A02: op.coo,
  A03: fin.cfo,
  A04: op.cto,
  A05: content.cmo,
  A06: disc.productDiscovery,
  A07: content.trendResearch,
  A09: op.productValidation,
  A21: ful.supplierPerformance,
  A42: ful.orderManagement,
  A61: growthMod.growth,
  A62: finder.productFinder,
  A63: research.growthResearch,
  A64: privatePages.privateBuyerPages,
  A30: mkt.socialManager,
  A08: idle.competitorResearch,
  A13: idle.productImages,
  A16: idle.affiliateDiscovery,
  A18: idle.approvalMonitor,
  A24: search.keywordResearch,
  A20: ai.supplierDiscovery,
  A25: ai.contentWriting,
  A17: apps.affiliateRegistration,
  A38: referrals.referralRewards,
  A37: ai.partnershipMarketing,
  A40: ai.shoppingAssistant,
  A28: search.searchPerformance,
  A33: mkt.metaPublisher,
  A34: mkt.pinterestPublisher,
  A36: mkt.emailMarketing,
  A39: mkt.advertising,
  A43: ful.shippingManagement,
  A44: ful.returnManagement,
  A10: op.productCategorisation,
  A11: op.duplicateDetection,
  A12: content.productListing,
  A14: op.inventoryMonitoring,
  A15: op.dynamicPricing,
  A22: insights.commissionOptimisation,
  A23: op.technicalSeo,
  A26: content.contentVerification,
  A27: insights.internalLinking,
  A29: content.internationalSeo,
  A41: content.customerSupport,
  A45: op.customerRetention,
  A46: content.customerFeedback,
  A19: partners.affiliateLinks,
  A47: partners.commissionTracking,
  A48: insights.paymentReconciliation,
  A49: fin.profitability,
  A50: insights.businessIntelligence,
  A51: insights.conversion,
  A52: op.websiteHealth,
  A53: op.databaseManagement,
  A54: op.backup,
  A55: op.defensiveSecurity,
  A56: op.complianceMonitor,
  A57: op.costControl,
  A58: op.dataQuality,
  A59: op.automationSupervisor,
  A60: fin.ownerReporting,
};
