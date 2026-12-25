import type pg from 'pg';
import type { AgentDefinition, Flags } from '@gacp/core';

export interface OwnerActionInput {
  kind: string;
  title: string;
  reason: string;
  service: string;
  officialLink?: string;
  informationNeeded?: string;
  commercialConsequence?: string;
  recommendedResponse?: string;
  continuation?: { agent: string; task?: string; payload?: unknown };
  urgency?: 'normal' | 'urgent' | 'critical';
  dedupeKey: string;
}

export interface AgentContext {
  db: pg.Pool;
  agent: AgentDefinition;
  runId: string;
  env: Record<string, string | undefined>;
  flags: Flags;
  now: Date;
  /** How this run started (schedule, manual, retry, event), when the orchestrator knows it. */
  trigger?: string;
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, data?: unknown): Promise<void>;
  recordCost(provider: string, model: string | null, inputTokens: number, outputTokens: number, costUsd: number): Promise<void>;
  /** Creates an owner action once (deduped). Returns true if newly created. */
  ownerAction(a: OwnerActionInput): Promise<boolean>;
  /** Inter-agent communication: queue a task for another agent (deduped). */
  enqueueTask(agentCode: string, kind: string, payload: unknown, dedupeKey?: string): Promise<void>;
  getState<T = Record<string, unknown>>(): Promise<T>;
  setState(patch: Record<string, unknown>): Promise<void>;
}

export type AgentHandler = (ctx: AgentContext) => Promise<Record<string, unknown>>;

export function makeContext(db: pg.Pool, agent: AgentDefinition, runId: string, env: Record<string, string | undefined>, flags: Flags): AgentContext {
  return {
    db, agent, runId, env, flags, now: new Date(),
    async log(level, message, data) {
      await db.query('INSERT INTO agent_logs (agent_code, run_id, level, message, data) VALUES ($1,$2,$3,$4,$5)', [agent.code, runId, level, message, data == null ? null : JSON.stringify(data)]);
    },
    async recordCost(provider, model, inTok, outTok, cost) {
      await db.query('INSERT INTO agent_costs (agent_code, run_id, provider, model, input_tokens, output_tokens, cost_usd) VALUES ($1,$2,$3,$4,$5,$6,$7)', [agent.code, runId, provider, model, inTok, outTok, cost]);
      await db.query('UPDATE agent_runs SET cost_usd = cost_usd + $2 WHERE id = $1', [runId, cost]);
    },
    async ownerAction(a) {
      const r = await db.query(
        `INSERT INTO owner_actions (kind, title, reason, service, official_link, information_needed, commercial_consequence,
           recommended_response, continuation, urgency, created_by, dedupe_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
        [a.kind, a.title, a.reason, a.service, a.officialLink ?? null, a.informationNeeded ?? null, a.commercialConsequence ?? null,
          a.recommendedResponse ?? null, JSON.stringify(a.continuation ?? {}), a.urgency ?? 'normal', agent.code, a.dedupeKey],
      );
      // 22 Dec: a repeat of the same notice (Meta blocked, AI budget reached ...) replaces the older open one, so the owner sees it once.
      if ((r.rowCount ?? 0) > 0)
        await db.query(`UPDATE owner_actions SET status='dismissed', resolved_at=now() WHERE created_by=$1 AND title=$2 AND status='open' AND id <> $3`, [agent.code, a.title, r.rows[0].id]);
      return (r.rowCount ?? 0) > 0;
    },
    async enqueueTask(agentCode, kind, payload, dedupeKey) {
      await db.query(
        `INSERT INTO agent_tasks (agent_code, created_by, kind, payload, dedupe_key) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (dedupe_key) DO NOTHING`,
        [agentCode, agent.code, kind, JSON.stringify(payload ?? {}), dedupeKey ?? null],
      );
    },
    async getState() {
      const r = await db.query('SELECT persistent_state FROM agent_definitions WHERE code = $1', [agent.code]);
      return (r.rows[0]?.persistent_state ?? {}) as never;
    },
    async setState(patch) {
      await db.query('UPDATE agent_definitions SET persistent_state = persistent_state || $2::jsonb WHERE code = $1', [agent.code, JSON.stringify(patch)]);
    },
  };
}
