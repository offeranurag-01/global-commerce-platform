/**
 * Security events (S27, 15 Dec 2026). A visitor's IP is never stored: only a keyed, truncated hash, so repeated probes or
 * click bursts from one source can be grouped without keeping personal data. The key comes from APP_ENCRYPTION_KEY
 * (falls back to a per-process random key, which still groups within one run).
 */
import { createHmac, randomBytes } from 'node:crypto';
import type pg from 'pg';

let fallbackKey: Buffer | null = null;
export function ipHash(ip: string | undefined | null, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!ip) return null;
  const key = env.APP_ENCRYPTION_KEY ? `ip:${env.APP_ENCRYPTION_KEY}` : (fallbackKey ??= randomBytes(32));
  return createHmac('sha256', key).update(ip.replace(/^::ffff:/, '')).digest('hex').slice(0, 16);
}

export type SecurityEventKind = 'probe' | 'rate_limited' | 'ip_blocked' | 'login_locked' | 'mfa_locked';
export async function recordSecurityEvent(db: pg.Pool, e: { kind: SecurityEventKind; ipHash?: string | null; path?: string | null; ua?: string | null; detail?: unknown }) {
  await db.query(`INSERT INTO security_events (kind, ip_hash, path, ua, detail) VALUES ($1,$2,$3,$4,$5)`,
    [e.kind, e.ipHash ?? null, e.path?.slice(0, 300) ?? null, e.ua?.slice(0, 300) ?? null, e.detail == null ? null : JSON.stringify(e.detail)]);
}
