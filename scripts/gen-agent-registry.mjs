// Regenerates AGENT_REGISTRY.md from the code registry + implemented handlers. Run: node scripts/gen-agent-registry.mjs
import { AGENTS } from '../packages/core/dist/index.js';
import { readFileSync, writeFileSync } from 'node:fs';
const handlers = readFileSync(new URL('../apps/worker/src/handlers/index.ts', import.meta.url), 'utf8');
const implemented = new Set([...handlers.matchAll(/^\s+(A\d\d):/gm)].map((m) => m[1]));
const req = (a) => a.requires.map((r) => r.env ? `env \`${r.env}\`` : r.flag ? `flag \`${r.flag}\`` : r.note).join('; ') || '—';
let md = `# Agent registry\n\nGenerated from \`packages/core/src/agents.ts\` by \`scripts/gen-agent-registry.mjs\`. Do not edit by hand.\n\n`;
md += `**${implemented.size} of ${AGENTS.length} agents have implemented handlers.** The rest run as \`disabled\` with the reason "handler not implemented yet" — they are never faked.\n\n`;
md += `Schedules below are defaults (UTC unless noted). The live schedule is in \`agent_definitions.schedule\` and can be edited from the dashboard.\n\n`;
md += `| Code | Agent | Dept | Default schedule | Requires | LLM | Financial | Handler |\n|---|---|---|---|---|---|---|---|\n`;
for (const a of AGENTS) md += `| ${a.code} | ${a.name} | ${a.department} | \`${a.schedule}\`${a.timezone ? ` ${a.timezone}` : ''} | ${req(a)} | ${a.usesLlm ? 'yes' : 'no'} | ${a.financial ? 'yes' : 'no'} | ${implemented.has(a.code) ? '✅ implemented' : '⏳ not yet'} |\n`;
md += `\n## Common properties (S19)\nEvery agent has: unique ID, purpose, BullMQ task queue (shared \`agents\` queue + \`agent_tasks\` table for inter-agent work), permissions, approved tools, execution schedule, error handling with retries and exponential backoff, run metrics (\`agent_runs\`), daily cost limit (\`agent_costs\`, enforced by A57), activity logs (\`agent_logs\`), health/state, escalation to the Owner Action Centre after final failure, pause/resume, and persistent state (\`agent_definitions.persistent_state\`).\n`;
writeFileSync(new URL('../AGENT_REGISTRY.md', import.meta.url), md);
console.log(`wrote AGENT_REGISTRY.md (${implemented.size}/${AGENTS.length} implemented)`);
