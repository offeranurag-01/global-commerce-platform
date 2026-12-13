import type { AgentHandler } from '../context.js';
import * as op from './operations.js';
import * as fin from './finance.js';
import * as disc from './discovery.js';
import * as partners from './partners.js';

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
  A06: disc.productDiscovery,
  A09: op.productValidation,
  A10: op.productCategorisation,
  A11: op.duplicateDetection,
  A14: op.inventoryMonitoring,
  A15: op.dynamicPricing,
  A23: op.technicalSeo,
  A45: op.customerRetention,
  A19: partners.affiliateLinks,
  A47: partners.commissionTracking,
  A49: fin.profitability,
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
