// Group CEO channel, contract "group-status/1" (same shape for VideoAdda, BuySense, GameHub and APNAYAN).
// Pure rules shared by the controller and tests: auth check and task state transitions.
import { timingSafeEqual } from 'node:crypto';

export const TASK_STATUSES = ['assigned', 'accepted', 'rejected', 'in_progress', 'done', 'failed', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
const FINAL = new Set<TaskStatus>(['rejected', 'done', 'failed', 'cancelled']);

/** True only when a secret of 24+ chars is configured and the bearer token matches it (constant time). */
export function secretOk(header: string | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 24) return false;
  const got = Buffer.from(String(header ?? '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v) ?? '');
export const clip = (v: unknown, max: number): string | null => (v == null ? null : str(v).trim().slice(0, max) || null);
export const evidenceList = (v: unknown): string[] => (Array.isArray(v) ? v : v ? [v] : []).map((e) => str(e).trim().slice(0, 500)).filter(Boolean).slice(0, 20);

export type TaskRow = { status: string; response: string | null; evidence: string[]; history: Array<Record<string, unknown>>; agent: string };
export type TaskUpdate = { status?: string; response?: unknown; outcome?: unknown; evidence?: unknown; by?: unknown };

/** Applies an update to a task and returns the new fields, or throws a message for a 4xx. */
export function applyUpdate(t: TaskRow, b: TaskUpdate, now = new Date()) {
  const status = (b.status ?? t.status) as TaskStatus;
  if (!TASK_STATUSES.includes(status)) throw new TaskError(400, `status must be one of ${TASK_STATUSES.join(', ')}`);
  if (FINAL.has(t.status as TaskStatus) && status !== t.status) throw new TaskError(409, `Task is already ${t.status}`);
  const evidence = [...t.evidence, ...evidenceList(b.evidence)].slice(0, 50);
  if (status === 'done' && !evidence.length) throw new TaskError(400, 'A task is only done with evidence (links, ids or figures)');
  const response = clip(b.response, 2000);
  if (status === 'rejected' && !response && !t.response) throw new TaskError(400, 'Say why the task is rejected');
  const note = clip(b.response, 300) ?? clip(b.outcome, 300) ?? undefined;
  const history = [...t.history, { at: now.toISOString(), status, by: clip(b.by, 80) ?? t.agent, ...(note ? { note } : {}) }].slice(-50);
  return { status, response, outcome: clip(b.outcome, 2000), evidence, history };
}

export class TaskError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
