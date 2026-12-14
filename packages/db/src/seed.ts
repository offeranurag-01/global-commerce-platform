import type pg from 'pg';
import {
  AGENTS, CATEGORIES, COUNTRIES, CURRENCY_MINOR_UNITS, AFFILIATE_CANDIDATES, SUPPLIER_CANDIDATES,
  SPEC_CATEGORY_ALLOCATION, CATALOGUE_MILESTONES,
} from '@gacp/core';

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', fr: 'French', hi: 'Hindi', de: 'German', it: 'Italian', es: 'Spanish', nl: 'Dutch',
  ar: 'Arabic', ja: 'Japanese', sv: 'Swedish', pt: 'Portuguese', ms: 'Malay', id: 'Indonesian',
};

export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Upserts agent definitions from code. Owner edits to schedule, enabled, paused,
 * budget and permissions made in the dashboard are preserved (S20.8).
 */
export async function syncAgents(db: pg.Pool | pg.PoolClient): Promise<number> {
  // Only write rows that changed: a running agent may hold its row, and an unchanged upsert would wait on that lock (14 Dec outage).
  const cur = new Map((await db.query(`SELECT code, slug, name, department, purpose, tools, requires, uses_llm, financial FROM agent_definitions`)).rows.map((r) => [r.code, r]));
  const same = (a: (typeof AGENTS)[number], r: Record<string, any> | undefined) => !!r && r.slug === a.slug && r.name === a.name && r.department === a.department
    && r.purpose === a.purpose && JSON.stringify(r.tools) === JSON.stringify(a.tools) && JSON.stringify(r.requires) === JSON.stringify(a.requires)
    && r.uses_llm === a.usesLlm && r.financial === a.financial;
  for (const a of AGENTS) {
    if (same(a, cur.get(a.code))) continue;
    await db.query(
      `INSERT INTO agent_definitions (code, slug, name, department, purpose, schedule, timezone, permissions, tools,
         requires, uses_llm, financial, daily_cost_limit_usd, retry_attempts, retry_backoff_ms)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (code) DO UPDATE SET slug=EXCLUDED.slug, name=EXCLUDED.name, department=EXCLUDED.department,
         purpose=EXCLUDED.purpose, tools=EXCLUDED.tools, requires=EXCLUDED.requires, uses_llm=EXCLUDED.uses_llm,
         financial=EXCLUDED.financial, updated_at=now()`,
      [a.code, a.slug, a.name, a.department, a.purpose, a.schedule, a.timezone ?? 'UTC', a.permissions, a.tools,
        JSON.stringify(a.requires), a.usesLlm, a.financial, a.dailyCostLimitUsd, a.retry.attempts, a.retry.backoffMs],
    );
  }
  return AGENTS.length;
}

export async function seed(pool: pg.Pool): Promise<Record<string, number>> {
  const c = await pool.connect();
  const counts: Record<string, number> = {};
  try {
    await c.query('BEGIN');
    // Short waits: reference data already exists on a running site, so the server starts without it rather than wait on a busy row.
    await c.query(`SET LOCAL lock_timeout = '${Number(process.env.SEED_LOCK_TIMEOUT_MS ?? 5000)}ms'; SET LOCAL statement_timeout = '60s'`);
    for (const [code, mu] of Object.entries(CURRENCY_MINOR_UNITS))
      await c.query('INSERT INTO currencies (code, minor_units) VALUES ($1,$2) ON CONFLICT (code) DO NOTHING', [code, mu]);
    const langs = new Set(COUNTRIES.flatMap((x) => x.languages));
    for (const l of langs)
      await c.query('INSERT INTO languages (code, name) VALUES ($1,$2) ON CONFLICT DO NOTHING', [l, LANGUAGE_NAMES[l] ?? l]);
    for (const x of COUNTRIES)
      await c.query('INSERT INTO countries (code, name, currency_code, languages) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING', [x.code, x.name, x.currency, x.languages]);
    counts.countries = COUNTRIES.length;

    let cats = 0;
    for (const [i, cat] of CATEGORIES.entries()) {
      const { rows } = await c.query(
        `INSERT INTO categories (slug, name, scoring_profile, margin_key, target_count, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name WHERE categories.name IS DISTINCT FROM EXCLUDED.name RETURNING id`,
        [cat.slug, cat.name, cat.scoringProfile, cat.marginKey ?? null, SPEC_CATEGORY_ALLOCATION[cat.slug] ?? null, i],
      );
      if (!rows.length) rows.push(...(await c.query(`SELECT id FROM categories WHERE slug=$1`, [cat.slug])).rows);
      cats++;
      for (const [j, child] of cat.children.entries()) {
        await c.query(
          `INSERT INTO categories (parent_id, slug, name, scoring_profile, margin_key, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (slug) DO NOTHING`,
          [rows[0].id, `${cat.slug}--${slugify(child)}`, child, cat.scoringProfile, cat.marginKey ?? null, j],
        );
        cats++;
      }
    }
    counts.categories = cats;

    for (const p of AFFILIATE_CANDIDATES)
      await c.query(`INSERT INTO affiliate_programmes (name, kind, next_action) VALUES ($1,$2,'verify from official source') ON CONFLICT (name) DO NOTHING`, [p.name, p.kind]);
    counts.affiliate_candidates = AFFILIATE_CANDIDATES.length;
    for (const s of SUPPLIER_CANDIDATES)
      await c.query(`INSERT INTO suppliers (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [s]);
    counts.supplier_candidates = SUPPLIER_CANDIDATES.length;

    counts.agents = await syncAgents(c);

    // Budgets (S24, S17): owner-configurable. Paid ads default ZERO.
    const budgets: [string, number, string][] = [
      ['implementation_inr', 75000, 'INR'],
      ['monthly_tech_inr', 10000, 'INR'],
      ['paid_ads_monthly_usd', 0, 'USD'],
      ['ai_daily_usd', 1.5, 'USD'],
    ];
    for (const [k, v, cur] of budgets)
      await c.query('INSERT INTO budgets (key, amount, currency_code) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING', [k, v, cur]);

    const targets: [string, number, string, string][] = [
      ...CATALOGUE_MILESTONES.map((m, i) => [`catalogue_milestone_${i + 1}`, m, 'unique_products', 'objective, not guaranteed'] as [string, number, string, string]),
      ['revenue_milestone_1', 1000, 'USD/month', 'objective, not guaranteed'],
      ['revenue_milestone_2', 5000, 'USD/month', 'objective, not guaranteed'],
      ['revenue_milestone_3', 10000, 'USD/month', 'objective, not guaranteed'],
      ['revenue_long_term', 100000, 'USD/month', 'ambition, not guaranteed'],
      ['operating_profit_initial', 2000, 'USD/month', 'objective, not guaranteed'],
      ['publish_threshold', 40, 'score', 'S9.4 (owner set 40 for launch, 14 Dec 2026)'],
      ['daily_research_cap', 5000, 'products/day', 'S8.6'],
      ['daily_validate_cap', 5000, 'products/day', 'S8.6'],
      ['daily_publish_cap', 1000, 'products/day', 'S8.6'],
    ];
    for (const [k, v, u, n] of targets)
      await c.query('INSERT INTO business_targets (key, value, unit, note) VALUES ($1,$2,$3,$4) ON CONFLICT (key) DO NOTHING', [k, v, u, n]);

    for (const r of ['owner', 'admin', 'operator', 'analyst', 'customer'])
      await c.query('INSERT INTO roles (name) VALUES ($1) ON CONFLICT DO NOTHING', [r]);

    const settings: [string, unknown][] = [
      ['emergency_pause', false],
      ['site_url', process.env.SITE_URL ?? 'https://buysense.online'],
      ['brand_name', process.env.BRAND_NAME ?? null],
      ['social_daily_caps', { youtube_shorts: 2, instagram_reels: 2, facebook: 2, pinterest: 5, linkedin: 1, x: 2 }],
      ['content_monthly_targets', { comparisons: 30, buying_guides: 20, alternatives: 20, analyses: 10, educational: 10, tools: 3 }],
      // S7.6 direct-sale gate items only the owner can confirm; all false until confirmed in Admin → Settings
      // Estimated variable costs for direct sales (owner should replace with real PayPal/supplier figures)
      ['direct_cost_defaults', { packaging: 0, paymentFixedFee: 0.3, dutiesAndTaxes: 0, paymentProcessingRate: 0.044, fxRate: 0.03, returnProvisionRate: 0.03, replacementProvisionRate: 0.01, riskReserveRate: 0.01, note: 'estimates: confirm against your PayPal fee schedule and supplier terms' }],
      ['legal_entity', { legalName: 'Shashwatek Innovations Private Limited', constitution: 'Private Limited Company', gstin: '09ABQCS6175A1Z0', state: 'Uttar Pradesh', stateCode: '09', city: 'Lucknow', postalCode: '226010', email: 'info@buysense.online', phone: '+91-9151554418' }],
      ['direct_sale_readiness', { supplierOrderingVerified: false, returnResponsibilityEstablished: false, taxRequirementsAddressed: false, fundingLimitsConfigured: false, maxOrderValueUsd: 0 }],
    ];
    for (const [k, v] of settings)
      await c.query('INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [k, JSON.stringify(v)]);
    // Business details are now supplied (13 Dec 2026), so the compliance request is complete.
    await c.query(`UPDATE owner_actions SET status='done' WHERE dedupe_key='compliance:legal-entity' AND status IN ('open','in_progress')`);

    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
  return counts;
}
