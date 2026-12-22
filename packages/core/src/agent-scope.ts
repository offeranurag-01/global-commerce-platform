/**
 * The owner's standing scope rule for every agent (repeated 21 Dec and 22 Dec 2026 13:46 UTC: "keep agents aware that no
 * 2-3 country search, and all products and all trades except hazardous, explosives etc."). Built from the same lists the
 * outreach code uses, so the words every agent reads and the filters in code never drift apart.
 */
import { OUTREACH_NEVER } from './outreach-countries.js';
import { TRADE_SECTORS_EXCLUDED } from './trade-sectors.js';

export const SCOPE_EXCLUDED_COUNTRIES: string[] = Object.keys(OUTREACH_NEVER);

/** One plain paragraph, added to agent prompts and to the shared team signals. */
export const AGENT_SCOPE_RULE = `Owner's standing rule: work across ALL countries of the world, never just 2-3 (excluded: ${SCOPE_EXCLUDED_COUNTRIES.join(', ')}: `
  + `Pakistan by the owner's decision, the rest under trade sanctions), and ALL legal products, services and trades, never only the items mentioned so far `
  + `(excluded: hazardous and dangerous goods such as ${TRADE_SECTORS_EXCLUDED.join(', ')}). Examples the owner gives are never limits. `
  + 'Email rules by country (consent laws, EU until a lawyer confirms) still apply to outreach.';

export interface AgentScope { countries: string; excludedCountries: string[]; trades: string; excludedTrades: string[]; rule: string }

export function agentScope(): AgentScope {
  return {
    countries: 'all countries except the excluded ones', excludedCountries: SCOPE_EXCLUDED_COUNTRIES,
    trades: 'all legal products, services and trades except hazardous goods', excludedTrades: [...TRADE_SECTORS_EXCLUDED],
    rule: AGENT_SCOPE_RULE,
  };
}
