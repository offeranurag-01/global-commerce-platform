import type pg from 'pg';
import { SCOPE_EXCLUDED_COUNTRIES, excludedTrade, publicRequirementTitle, requirementSource } from '@gacp/core';

export const HIDDEN_NOTICES = 'requirements_hidden';
export interface PublicTender { id: string; kind: 'tender'; title: string; category: string | null; trade: string | null; country: string | null; closesAt: string; publishedOn: string | null; createdAt: string; source: { name: string; licence: string } }
/** Open notices we may show: known licence, allowed country and trade, not hidden by the owner, closing in more than a day. Never the buyer or the link. */
export async function publicTenders(db: Pick<pg.Pool, 'query'>, id?: string): Promise<PublicTender[]> {
  const rows = (await db.query(`SELECT id, source, country_code, buyer_name, title, category, trade, closes_at, published_on::text, created_at FROM open_tenders t
    WHERE closes_at > now() + interval '1 day' AND ($1::uuid IS NULL OR id=$1) AND NOT (coalesce(country_code,'') = ANY($2::text[]))
      AND NOT EXISTS (SELECT 1 FROM system_settings s WHERE s.key=$3 AND s.value ? t.id::text)
    ORDER BY published_on DESC NULLS LAST, created_at DESC, id LIMIT 5000`, [id ?? null, SCOPE_EXCLUDED_COUNTRIES, HIDDEN_NOTICES])).rows;
  return rows.flatMap((r) => {
    const source = requirementSource(r.source); const title = publicRequirementTitle(r.title, r.buyer_name);
    if (!source || !title || excludedTrade(`${r.title} ${r.trade ?? ''}`)) return [];
    return [{ id: r.id, kind: 'tender' as const, title, category: ['goods', 'services', 'works'].includes(r.category ?? '') ? r.category : null, trade: r.trade ? publicRequirementTitle(r.trade, r.buyer_name) : null,
      country: r.country_code, closesAt: new Date(r.closes_at).toISOString(), publishedOn: r.published_on, createdAt: new Date(r.created_at).toISOString(), source }];
  });
}
