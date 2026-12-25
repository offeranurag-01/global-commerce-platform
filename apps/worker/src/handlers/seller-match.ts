import { notTestRequestSql, notHeldEmailSql } from '@gacp/core';
/**
 * Owner 21 Dec 2026 12:58 UTC: "buyers can be our sellers for their products .. but not for all companies - just keep that
 * when we get any their product enquiry we will contact them". Every buyer prospect keeps what it makes or sells
 * (buyer_prospects.sells). When a confirmed RFQ names such a product, up to 5 matching buyers become supplier prospects
 * (matched sellers go first in the supplier email queue). Nobody gets a supplier pitch without a matching enquiry.
 */
import type { AgentContext } from '../context.js';
import { topicWords } from './buyer-outreach.js';

export async function matchSellersToRfqs(ctx: Pick<AgentContext, 'db' | 'log'>, perRfq = 5): Promise<{ rfqs: number; added: number }> {
  const rfqs = (await ctx.db.query(`SELECT id, request_text, details FROM shopping_requests
    WHERE kind='business' AND confirmed_at IS NOT NULL AND sellers_matched_at IS NULL AND ${notTestRequestSql()} AND created_at > now() - interval '30 days' ORDER BY created_at LIMIT 20`)).rows;
  let added = 0;
  for (const r of rfqs) {
    const words = topicWords(String(r.request_text ?? '')).slice(0, 6);
    if (words.length) {
      const m = (await ctx.db.query(`SELECT b.id, b.name, b.website, b.host, b.country_code, b.sells, b.contact_email, b.contact_source FROM buyer_prospects b
        WHERE b.contact_email IS NOT NULL AND cardinality(b.sells) > 0 AND b.status <> 'not_suitable' AND b.discovered_by <> 'hand-found'
          AND EXISTS (SELECT 1 FROM unnest(b.sells) x, unnest($1::text[]) w WHERE lower(x) LIKE '%' || w || '%')
          AND NOT EXISTS (SELECT 1 FROM partner_prospects p WHERE p.host=b.host)
          AND NOT EXISTS (SELECT 1 FROM outreach_suppressions s WHERE s.email=b.contact_email) AND ${notHeldEmailSql('b.contact_email')}
        ORDER BY b.created_at LIMIT $2`, [words, perRfq])).rows;
      for (const b of m) {
        const ins = await ctx.db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, categories, discovered_by, contact_email, contact_source, source_url)
          VALUES ('other',$1,$2,$3,$4,$5,'A37-rfq-match',$6,$7,$8) ON CONFLICT (host) DO NOTHING`,
          [b.name, b.website, b.host, b.country_code, b.sells.slice(0, 3), b.contact_email, b.contact_source, b.contact_source]);
        added += ins.rowCount ?? 0;
      }
    }
    await ctx.db.query(`UPDATE shopping_requests SET sellers_matched_at=now() WHERE id=$1`, [r.id]);
  }
  if (rfqs.length) await ctx.log('info', 'RFQ seller match', { rfqs: rfqs.length, added });
  return { rfqs: rfqs.length, added };
}
