import type pg from 'pg';
import type { CommissionRow } from '@gacp/core';

export interface CommissionImportStats { inserted: number; updated: number; unchanged: number; refused: number; matchedClicks: number }

/**
 * Upserts network-reported commissions (S23). Network figures are the source of truth;
 * a commission already marked paid is never moved back to pending or approved.
 */
export async function importCommissions(db: pg.Pool, programmeId: string, rows: CommissionRow[]): Promise<CommissionImportStats> {
  const s: CommissionImportStats = { inserted: 0, updated: 0, unchanged: 0, refused: 0, matchedClicks: 0 };
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      const cur = (await client.query(`SELECT status, amount::float FROM commissions WHERE programme_id=$1 AND network_transaction_id=$2 FOR UPDATE`, [programmeId, r.transactionId])).rows[0];
      if (!cur) {
        await client.query(`INSERT INTO commissions (programme_id, network_transaction_id, sub_id, status, amount, currency_code, sale_amount, event_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [programmeId, r.transactionId, r.subId, r.status, r.amount, r.currency, r.saleAmount, r.eventAt]);
        s.inserted++;
      } else if (cur.status === 'paid' && r.status !== 'paid' && r.status !== 'reversed') {
        s.refused++;
      } else if (cur.status !== r.status || cur.amount !== r.amount) {
        await client.query(`UPDATE commissions SET status=$3, amount=$4, sale_amount=$5, sub_id=COALESCE($6, sub_id),
            status_changed_at = CASE WHEN status <> $3 THEN now() ELSE status_changed_at END
          WHERE programme_id=$1 AND network_transaction_id=$2`, [programmeId, r.transactionId, r.status, r.amount, r.saleAmount, r.subId]);
        s.updated++;
      } else s.unchanged++;
    }
    const subs = rows.map((r) => r.subId).filter((x): x is string => !!x);
    if (subs.length) s.matchedClicks = Number((await client.query(`SELECT count(*) n FROM affiliate_clicks WHERE sub_id = ANY($1)`, [subs])).rows[0].n);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  return s;
}
