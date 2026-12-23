import type pg from 'pg';
import { whatsappDigits, WHATSAPP_CONSENT_TEXT, WHATSAPP_CONSENT_VERSION } from '@gacp/core';

/** Stores an opt-in to WhatsApp contact (ticked box on our own form). Returns false when the number is not valid. */
export async function recordWhatsappConsent(db: pg.Pool | pg.PoolClient, c: { phone: string; email?: string | null; source: 'rfq' | 'supplier'; sourceId?: string | null }): Promise<boolean> {
  const phone = whatsappDigits(c.phone);
  if (!phone) return false;
  await db.query(`INSERT INTO whatsapp_consents (phone, email, source, source_id, wording, wording_version) VALUES ($1,$2,$3,$4,$5,$6)`,
    [phone, c.email ?? null, c.source, c.sourceId ?? null, WHATSAPP_CONSENT_TEXT, WHATSAPP_CONSENT_VERSION]);
  return true;
}

/** Opt-out (STOP reply or email): withdraws every live consent for the number. Returns how many were withdrawn. */
export async function withdrawWhatsappConsent(db: pg.Pool | pg.PoolClient, phone: string): Promise<number> {
  const d = whatsappDigits(phone);
  if (!d) return 0;
  return (await db.query(`UPDATE whatsapp_consents SET withdrawn_at=now() WHERE phone=$1 AND withdrawn_at IS NULL`, [d])).rowCount ?? 0;
}
