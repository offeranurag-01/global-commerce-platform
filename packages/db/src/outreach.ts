import { createHmac, timingSafeEqual } from 'node:crypto';

/** Unsubscribe token for supplier outreach emails: HMAC of the address, so the link works without storing tokens. */
export function outreachStopToken(env: Record<string, string | undefined>, email: string): string {
  const key = env.APP_ENCRYPTION_KEY ?? env.CRON_SECRET ?? 'buysense-outreach';
  return createHmac('sha256', key).update(`outreach-stop:${email.trim().toLowerCase()}`).digest('base64url').slice(0, 32);
}
export function outreachStopValid(env: Record<string, string | undefined>, email: string, token: string): boolean {
  const want = Buffer.from(outreachStopToken(env, email)); const got = Buffer.from(String(token));
  return want.length === got.length && timingSafeEqual(want, got);
}
