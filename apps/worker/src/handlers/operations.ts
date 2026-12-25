/**
 * Deterministic operational handlers. Each one does real work against the
 * database; none of them fabricates data. Where an input source is missing the
 * result says so explicitly instead of inventing a value.
 */
import { SELF_LIMITED_AGENTS } from './ai-share.js';
import { sendMail, smtpConfig, syncCountryOffers } from '@gacp/db';
import { spawn } from 'node:child_process';
import { mkdir, stat, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { Redis as IORedis } from 'ioredis';
import {
  scoreProduct, SCORING_PROFILES, DEFAULT_PUBLISH_THRESHOLD, DEFAULT_TARGET_MARGINS, decideDirectSale, sumFixed, sumVariable,
  normaliseText, type ScoringProfileName, type FixedCosts, type VariableRates,
} from '@gacp/core';
import { extractSpecs, categoriseProduct, CATEGORY_RULES_VERSION, screenProduct, SCREEN_VERSION } from '@gacp/core';
import type { AgentHandler } from '../context.js';

// ─── A52 Website health ───
export const websiteHealth: AgentHandler = async (ctx) => {
  const checks: Record<string, { ok: boolean; ms: number; error?: string }> = {};
  const time = async (name: string, fn: () => Promise<unknown>) => {
    const t = Date.now();
    try { await fn(); checks[name] = { ok: true, ms: Date.now() - t }; }
    catch (e) { checks[name] = { ok: false, ms: Date.now() - t, error: (e as Error).message }; }
  };
  await time('database', () => ctx.db.query('SELECT 1'));
  // Redis is only part of the VPS (Docker) deployment; tick mode on shared hosting has none.
  if (ctx.env.REDIS_URL) await time('redis', async () => {
    const r = new IORedis(ctx.env.REDIS_URL ?? 'redis://localhost:6379', { lazyConnect: true, maxRetriesPerRequest: 1 });
    try { await r.connect(); await r.ping(); } finally { r.disconnect(); }
  });
  for (const [name, url] of [['api', ctx.env.API_HEALTH_URL], ['web', ctx.env.WEB_HEALTH_URL]] as const) {
    if (!url) continue;
    await time(name, async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    });
  }
  const failed = Object.entries(checks).filter(([, v]) => !v.ok).map(([k]) => k);
  if (failed.length) {
    await ctx.ownerAction({
      kind: 'risk', urgency: 'critical', title: `Service down: ${failed.join(', ')}`,
      reason: 'Health check failed', service: 'infrastructure',
      recommendedResponse: 'Check `docker compose ps` and logs on the server',
      dedupeKey: `health:${failed.sort().join(',')}:${ctx.now.toISOString().slice(0, 13)}`,
    });
  }
  await ctx.setState({ lastHealth: checks });
  return { checks, failed };
};

// ─── A59 Automation supervisor ───
export const automationSupervisor: AgentHandler = async (ctx) => {
  // Runs stuck in "running" for over an hour are marked failed (worker crashed mid-run).
  const stuck = await ctx.db.query(
    `UPDATE agent_runs SET status='failed', finished_at=now(), error='stale: no completion within 60 minutes'
     WHERE status='running' AND started_at < now() - interval '60 minutes' RETURNING agent_code`,
  );
  // Inter-agent tasks: failed tasks under the attempt limit go back to the queue; others to dead letter.
  const requeued = await ctx.db.query(
    `UPDATE agent_tasks SET status='queued', updated_at=now() WHERE status='failed' AND attempts < 5 RETURNING id`,
  );
  const dead = await ctx.db.query(
    `UPDATE agent_tasks SET status='dead_letter', updated_at=now() WHERE status='failed' AND attempts >= 5 RETURNING id`,
  );
  const failedAgents = await ctx.db.query(`SELECT code FROM agent_definitions WHERE state='failed'`);
  return { stuckRunsFailed: stuck.rowCount, tasksRequeued: requeued.rowCount, tasksDeadLettered: dead.rowCount, agentsInFailedState: failedAgents.rows.map((r) => r.code) };
};

// ─── A57 Cost control ───
export const costControl: AgentHandler = async (ctx) => {
  const perAgent = await ctx.db.query(
    `SELECT d.code, d.daily_cost_limit_usd::float AS lim, coalesce(sum(c.cost_usd),0)::float AS spent
       FROM agent_definitions d LEFT JOIN agent_costs c ON c.agent_code=d.code AND c.incurred_at >= date_trunc('day', now())
      GROUP BY d.code, d.daily_cost_limit_usd`,
  );
  const over = perAgent.rows.filter((r) => r.lim > 0 && r.spent >= r.lim).map((r) => r.code);
  const total = perAgent.rows.reduce((s, r) => s + r.spent, 0);
  const budget = await ctx.db.query(`SELECT amount::float AS a FROM budgets WHERE key='ai_daily_usd'`);
  const dailyBudget = budget.rows[0]?.a ?? 0;
  const globalOver = dailyBudget > 0 && total >= dailyBudget;
  // Non-essential LLM agents are budget-paused; customer & financial agents keep running (S24.6).
  const essential = new Set(['A40', 'A41', 'A42', 'A44', 'A48', 'A52', 'A59']);
  // Self-limited agents (A37) check their own AI share before every AI call and keep doing their free work (crawler, emails).
  for (const c of SELF_LIMITED_AGENTS) essential.add(c);
  const toPause = globalOver
    ? (await ctx.db.query(`SELECT code FROM agent_definitions WHERE uses_llm`)).rows.map((r) => r.code).filter((c) => !essential.has(c))
    : over.filter((c) => !essential.has(c));
  await ctx.db.query(`UPDATE system_settings SET value = $1::jsonb, updated_at=now() WHERE key='budget_paused_agents'`, [JSON.stringify(toPause)]);
  await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('budget_paused_agents', $1::jsonb) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(toPause)]);
  // 22 Dec: keep a 7-day log of which agents the cap stopped and when, so the 08:30 IST report can name yesterday's.
  if (toPause.length) {
    const today = ctx.now.toISOString().slice(0, 10);
    const log = ((await ctx.db.query(`SELECT value FROM system_settings WHERE key='budget_paused_log'`)).rows[0]?.value ?? {}) as Record<string, Record<string, string>>;
    const day = log[today] ?? {};
    for (const c of toPause) day[c] ??= ctx.now.toISOString();
    log[today] = day;
    for (const d of Object.keys(log)) if (d < new Date(ctx.now.getTime() - 7 * 86400_000).toISOString().slice(0, 10)) delete log[d];
    await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('budget_paused_log', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(log)]);
  }
  if (globalOver)
    await ctx.ownerAction({ kind: 'financial_limit', urgency: 'urgent', title: 'Daily AI budget reached', reason: `AI spend today $${total.toFixed(2)} ≥ budget $${dailyBudget}`, service: 'cost control', recommendedResponse: 'Raise ai_daily_usd in System settings or leave paused until tomorrow', dedupeKey: `ai-budget:${ctx.now.toISOString().slice(0, 10)}` });
  return { aiSpendTodayUsd: total, dailyBudgetUsd: dailyBudget, budgetPaused: toPause };
};

// ─── A54 Backup management ───
function run(cmd: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { env });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${code}: ${err.slice(0, 500)}`))));
  });
}

/**
 * BACKUP_MODE=external: the dump is made outside this process (GitHub Actions
 * workflow `backup.yml`, which dumps, verifies with pg_restore --list, encrypts and
 * records `last_external_backup`). Here we only verify it is recent; a stale or
 * missing backup becomes an owner action instead of a silent gap.
 */
async function verifyExternalBackup(ctx: Parameters<AgentHandler>[0]) {
  const r = await ctx.db.query(`SELECT value FROM system_settings WHERE key='last_external_backup'`);
  const v = r.rows[0]?.value as { at?: string; tables?: number; sizeBytes?: number } | undefined;
  const ageH = v?.at ? (ctx.now.getTime() - new Date(v.at).getTime()) / 3_600_000 : Infinity;
  const ok = ageH <= 26 && (v?.tables ?? 0) > 0;
  if (!ok)
    await ctx.ownerAction({
      kind: 'risk', urgency: 'urgent', title: v ? 'Daily backup is overdue' : 'No verified backup yet',
      reason: v ? `Last verified backup ${ageH.toFixed(1)} hours ago` : 'The backup workflow has not reported a backup',
      service: 'backups', informationNeeded: 'GitHub repository secrets DATABASE_URL and BACKUP_PASSPHRASE',
      recommendedResponse: 'Add the secrets (see HOSTING_HOSTINGER.md) and run the "Backup" workflow once from the Actions tab',
      dedupeKey: `backup:external:${ctx.now.toISOString().slice(0, 10)}`,
    });
  await ctx.setState({ lastExternalBackup: v ?? null, ageHours: Number.isFinite(ageH) ? ageH : null });
  return { mode: 'external', ok, lastBackup: v ?? null };
}

export const backup: AgentHandler = async (ctx) => {
  if (ctx.env.BACKUP_MODE === 'external') return verifyExternalBackup(ctx);
  const url = ctx.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL not set');
  const dir = ctx.env.BACKUP_DIR ?? '/backups';
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `db-${ctx.now.toISOString().replace(/[:.]/g, '-')}.dump`);
  await run('pg_dump', ['--format=custom', '--no-owner', `--file=${file}`, url], process.env);
  const size = (await stat(file)).size;
  // Structural verification of every backup
  const listing = await run('pg_restore', ['--list', file], process.env);
  const tables = (listing.match(/ TABLE /g) ?? []).length;
  let restoreTest: Record<string, unknown> | null = null;
  // Weekly full restore test (S20.6) into a throwaway database, Sundays or on demand.
  if (ctx.now.getUTCDay() === 0 || ctx.env.BACKUP_RESTORE_TEST === 'always') {
    const u = new URL(url);
    const testDb = `restore_test_${Date.now()}`;
    const admin = new URL(url); admin.pathname = '/postgres';
    const target = new URL(url); target.pathname = `/${testDb}`;
    await run('psql', [admin.toString(), '-c', `CREATE DATABASE ${testDb}`], process.env);
    try {
      await run('pg_restore', ['--no-owner', `--dbname=${target.toString()}`, file], process.env);
      const cnt = await run('psql', [target.toString(), '-tAc', 'SELECT count(*) FROM agent_definitions'], process.env);
      restoreTest = { ok: Number(cnt.trim()) > 0, agentRows: Number(cnt.trim()), source: u.pathname };
    } finally {
      await run('psql', [admin.toString(), '-c', `DROP DATABASE IF EXISTS ${testDb}`], process.env).catch(() => {});
    }
  }
  // retention
  const keep = Number(ctx.env.BACKUP_KEEP ?? 14);
  const dumps = (await readdir(dir)).filter((f) => f.startsWith('db-') && f.endsWith('.dump')).sort();
  for (const f of dumps.slice(0, Math.max(0, dumps.length - keep))) await unlink(path.join(dir, f));
  await ctx.setState({ lastBackup: { file, size, tables, at: ctx.now.toISOString(), restoreTest } });
  if (!ctx.env.BACKUP_OFFSITE_TARGET)
    await ctx.ownerAction({ kind: 'risk', title: 'Backups are stored on the same server only', reason: 'No off-site backup target configured', service: 'backups', informationNeeded: 'An S3-compatible bucket (e.g. Backblaze B2, Cloudflare R2) and access keys', recommendedResponse: 'Create a bucket and set BACKUP_OFFSITE_TARGET', dedupeKey: 'backup:offsite-missing' });
  return { file, sizeBytes: size, tables, restoreTest };
};

// ─── A14 Inventory monitoring + A58 Data quality ───
export const inventoryMonitoring: AgentHandler = async (ctx) => {
  const stale = await ctx.db.query(
    // Our own (supplier/POD) offers: the price is ours (A15) and rarely changes, so freshness is when the supplier last
    // confirmed cost and stock (last_verified_at). Using the price date marked every CJ offer stale minutes after it went
    // live (17 Dec: 0 own products visible in the US).
    `UPDATE offers SET status='stale' WHERE status='active'
       AND (CASE WHEN model IN ('dropship','print_on_demand') THEN greatest(price_observed_at, last_verified_at) ELSE price_observed_at END) + freshness_ttl < now()
     RETURNING id`,
  );
  const oos = await ctx.db.query(
    `UPDATE products p SET status='out_of_stock', updated_at=now()
      WHERE p.status='active' AND NOT EXISTS (
        SELECT 1 FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.availability IN ('in_stock','preorder'))
      RETURNING id`,
  );
  const back = await ctx.db.query(
    `UPDATE products p SET status='active', updated_at=now()
      WHERE p.status='out_of_stock' AND EXISTS (
        SELECT 1 FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.availability IN ('in_stock','preorder'))
      RETURNING id`,
  );
  for (const r of back.rows) await ctx.enqueueTask('A45', 'back_in_stock', { productId: r.id }, `bis:${r.id}:${ctx.now.toISOString().slice(0, 10)}`);
  const adWatch = await watchAdProducts(ctx);
  return { offersMarkedStale: stale.rowCount, productsOutOfStock: oos.rowCount, productsBackInStock: back.rowCount, adWatch };
};

/**
 * Products a running ad links to (traffic thread, 17 Dec: Meta carousel ad 120254909188330684). If one goes off sale or its
 * price changes, the ad must be swapped: raise an urgent owner action once per change. Baseline prices are kept in the setting.
 */
async function watchAdProducts(ctx: Parameters<AgentHandler>[0]) {
  const row = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='ads_watch'`)).rows[0]?.value as
    { ad?: string; slugSuffixes?: string[]; baseline?: Record<string, number> } | undefined;
  if (!row?.slugSuffixes?.length) return null;
  // 24 Dec: all paid ads were stopped on 21 Dec (owner), yet "A product in the running Meta ad changed" stayed urgent. With no
  // impressions recorded in the last 3 days there is no running ad: close those actions and raise none.
  const delivering = Number((await ctx.db.query(`SELECT coalesce(sum(impressions),0)::int n FROM ad_spend_daily WHERE day >= $1::date - 3`, [ctx.now.toISOString().slice(0, 10)])).rows[0]?.n ?? 0) > 0;
  if (!delivering) {
    const closed = (await ctx.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key LIKE 'adwatch:%' AND status IN ('open','in_progress')`)).rowCount ?? 0;
    return { watched: row.slugSuffixes.length, problems: [], skipped: 'no ad delivery in 3 days', closed };
  }
  const baseline = { ...(row.baseline ?? {}) };
  const problems: string[] = [];
  for (const sfx of row.slugSuffixes) {
    const r = (await ctx.db.query(`SELECT p.slug, p.title, p.status,
        (SELECT min(o.price)::float FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.availability='in_stock' AND o.country_code='US'
           AND o.model IN ('dropship','print_on_demand','digital')) price
      FROM products p WHERE p.slug LIKE '%-' || $1 ORDER BY p.updated_at DESC LIMIT 1`, [sfx])).rows[0];
    if (!r || r.status !== 'active' || r.price == null) { problems.push(`${r?.title ?? sfx}: no longer on sale in the US`); continue; }
    if (baseline[sfx] == null) baseline[sfx] = r.price;
    else if (Math.abs(baseline[sfx]! - r.price) >= 0.01) { problems.push(`${r.title}: price changed from $${baseline[sfx]!.toFixed(2)} to $${r.price.toFixed(2)}`); baseline[sfx] = r.price; }
  }
  await ctx.db.query(`UPDATE system_settings SET value = value || jsonb_build_object('baseline', $1::jsonb, 'checkedAt', $2::text), updated_at=now() WHERE key='ads_watch'`, [JSON.stringify(baseline), ctx.now.toISOString()]);
  for (const pr of problems)
    await ctx.ownerAction({ kind: 'risk', service: 'meta_ads', urgency: 'urgent', title: 'A product in the running Meta ad changed', reason: `${pr}. Ad ${row.ad ?? ''} links to it.`,
      recommendedResponse: 'Swap that card in the carousel ad (traffic thread) or pause the ad until it is back.', dedupeKey: `adwatch:${pr}`.slice(0, 200) });
  return { watched: row.slugSuffixes.length, problems };
}

export const dataQuality: AgentHandler = async (ctx) => {
  const q = async (sql: string) => Number((await ctx.db.query(sql)).rows[0].n);
  const issues = {
    activeOffersZeroPrice: await q(`SELECT count(*) n FROM offers WHERE status='active' AND price = 0 AND model <> 'lead_gen'`),
    priceJumpOver50pct: await q(`SELECT count(*) n FROM (SELECT offer_id, price, lag(price) OVER (PARTITION BY offer_id ORDER BY observed_at) prev FROM price_history WHERE observed_at > now() - interval '1 day') t WHERE prev > 0 AND abs(price - prev) / prev > 0.5`),
    activeProductsNoOffer: await q(`SELECT count(*) n FROM products p WHERE status='active' AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.product_id=p.id)`),
    offersMissingProvenance: await q(`SELECT count(*) n FROM offers WHERE source_url IS NULL OR commercial_rights IS NULL`),
    affiliateOffersWithoutTrackedUrl: await q(`SELECT count(*) n FROM offers WHERE model IN ('affiliate','software_affiliate') AND status='active' AND tracked_url IS NULL`),
    syntheticActiveInProduction: ctx.env.NODE_ENV === 'production' ? await q(`SELECT count(*) n FROM products WHERE is_synthetic AND status='active'`) : 0,
  };
  // Zero-priced active offers are suspended rather than shown (HR.7)
  await ctx.db.query(`UPDATE offers SET status='suspended' WHERE status='active' AND price = 0 AND model <> 'lead_gen'`);
  if (issues.syntheticActiveInProduction > 0)
    await ctx.db.query(`UPDATE products SET status='suspended' WHERE is_synthetic AND status='active'`);
  return issues;
};

// ─── A09 Product validation ───
export const productValidation: AgentHandler = async (ctx) => {
  // Owner item 3 (17 Dec): fill technical specs for products imported before the importer extracted them. Each product is
  // read once (compliance.specs marks it); only facts labelled in the supplier's own text are kept.
  let specsAdded = 0;
  const bare = (await ctx.db.query(`SELECT id, description FROM products p WHERE description IS NOT NULL AND NOT (coalesce(compliance,'{}'::jsonb) ? 'specs')
      AND NOT EXISTS (SELECT 1 FROM product_specs s WHERE s.product_id=p.id) ORDER BY (status='active') DESC, updated_at DESC LIMIT 500`)).rows;
  for (const b of bare) {
    for (const sp of extractSpecs(b.description)) {
      specsAdded += (await ctx.db.query(`INSERT INTO product_specs (product_id, key, value, unit, source) VALUES ($1,$2,$3,$4,'supplier_text') ON CONFLICT DO NOTHING`, [b.id, sp.key, sp.value, sp.unit ?? null])).rowCount ?? 0;
    }
    await ctx.db.query(`UPDATE products SET compliance = coalesce(compliance,'{}'::jsonb) || '{"specs":1}'::jsonb WHERE id=$1`, [b.id]);
  }
  const thresholdRow = await ctx.db.query(`SELECT value::float v FROM business_targets WHERE key='publish_threshold'`);
  const threshold = thresholdRow.rows[0]?.v ?? DEFAULT_PUBLISH_THRESHOLD;
  const capRow = await ctx.db.query(`SELECT value::int v FROM business_targets WHERE key='daily_validate_cap'`);
  const cap = capRow.rows[0]?.v ?? 1000;
  const doneToday = Number((await ctx.db.query(`SELECT count(*) n FROM agent_logs WHERE agent_code='A09' AND message='validated' AND logged_at >= date_trunc('day', now())`)).rows[0].n);
  const limit = Math.max(0, Math.min(200, cap - doneToday));
  // Re-screen products flagged by an older keyword list (never ones the owner reviewed): cleared ones go back to scoring.
  let rescreened = 0, cleared = 0;
  const old = (await ctx.db.query(`SELECT id, title, description, source_category, compliance FROM products
      WHERE status='needs_review' AND compliance ? 'screen' AND compliance->>'screen' <> $1 AND NOT compliance ? 'reviewedBy' LIMIT 1000`, [SCREEN_VERSION])).rows;
  for (const p of old) {
    const sc = screenProduct(p.title, p.description, p.source_category);
    await ctx.db.query(`UPDATE products SET compliance = compliance || $2::jsonb, status = CASE WHEN $3 THEN status ELSE 'pending' END, updated_at=now() WHERE id=$1`,
      [p.id, JSON.stringify({ legal: !sc.flagged, safety: !sc.flagged, flags: sc.categories, screen: SCREEN_VERSION }), sc.flagged]);
    rescreened++; if (!sc.flagged) cleared++;
  }
  // Live products are checked once against a newer keyword list too (25 Dec: a microneedle was on the home page because the list
  // only ran at import). By title only: a word somewhere in a long description must not take a live product down unseen.
  const liveOld = (await ctx.db.query(`SELECT id, title FROM products WHERE status IN ('active','out_of_stock') AND NOT is_synthetic
      AND coalesce(compliance->>'titleScreen','') <> $1 AND NOT coalesce(compliance,'{}'::jsonb) ? 'reviewedBy' LIMIT 5000`, [SCREEN_VERSION])).rows;
  const flaggedLive = liveOld.map((p) => ({ id: p.id as string, sc: screenProduct(p.title) })).filter((x) => x.sc.flagged);
  for (const { id, sc } of flaggedLive) {
    await ctx.db.query(`UPDATE products SET status='needs_review', compliance = coalesce(compliance,'{}'::jsonb) || $2::jsonb, updated_at=now() WHERE id=$1`,
      [id, JSON.stringify({ legal: false, safety: false, flags: sc.categories, screen: SCREEN_VERSION })]);
    await ctx.log('warn', 'live product sent to review by the keyword list', { productId: id, flags: sc.categories, terms: sc.terms });
  }
  if (liveOld.length) await ctx.db.query(`UPDATE products SET compliance = coalesce(compliance,'{}'::jsonb) || jsonb_build_object('titleScreen', $2::text) WHERE id = ANY($1::uuid[])`,
    [liveOld.map((p) => p.id), SCREEN_VERSION]);
  const { rows } = await ctx.db.query(
    `SELECT p.id, p.product_type, p.description, p.compliance, c.scoring_profile, p.competitive_position,
            (SELECT count(*) FROM product_specs s WHERE s.product_id=p.id) specs,
            (SELECT count(*) FROM product_images i WHERE i.product_id=p.id) images,
            (SELECT bool_or(m.verified) FROM offers o JOIN merchants m ON m.id=o.merchant_id WHERE o.product_id=p.id) merchant_verified,
            (SELECT max(CASE WHEN ap.status IN ('approved','integrated') OR s.status IN ('verified','active') THEN 1 WHEN ap.status='provisional' THEN 0.6 ELSE 0 END)
               FROM offers o LEFT JOIN affiliate_programmes ap ON ap.id=o.programme_id LEFT JOIN suppliers s ON s.id=o.supplier_id WHERE o.product_id=p.id) partner_standing,
            (SELECT bool_and(o.model IN ('affiliate','software_affiliate','lead_gen')) FROM offers o WHERE o.product_id=p.id) affiliate_only,
            (SELECT bool_or(o.price > 0 AND o.min_price IS NOT NULL AND o.price >= o.min_price) FROM offers o WHERE o.product_id=p.id AND o.model IN ('dropship','print_on_demand','digital')) direct_margin_ok,
            (SELECT bool_or(o.model NOT IN ('dropship','print_on_demand') OR o.shipping_price IS NOT NULL) FROM offers o WHERE o.product_id=p.id AND o.availability='in_stock') delivery_known,
            (SELECT count(*) FROM offers o WHERE o.product_id=p.id AND o.availability='in_stock') in_stock,
            (SELECT max(coalesce(o.commission_rate, ap.commission_rate)) FROM offers o LEFT JOIN affiliate_programmes ap ON ap.id=o.programme_id WHERE o.product_id=p.id) commission,
            (SELECT count(*) FROM search_history h WHERE h.query ILIKE '%' || split_part(p.title,' ',1) || '%' AND h.searched_at > now() - interval '30 days') demand_hits
       FROM products p LEFT JOIN categories c ON c.id=p.category_id
      WHERE p.status IN ('research','pending') AND p.merged_into IS NULL
      -- Never-scored and newly priced (pending) products first, then the longest-unchecked, so every product gets its turn.
      ORDER BY (p.opportunity_score IS NULL OR p.status='pending') DESC, p.updated_at LIMIT $1`, [limit]);
  let published = 0, review = 0, research = 0;
  for (const p of rows) {
    const comp = p.compliance ?? {};
    const checks = {
      legal: comp.legal === true,
      licence: comp.licence === true,
      safety: comp.safety === true,
      distributionRights: p.product_type === 'digital' ? comp.distributionRights === true : comp.distributionRights !== false,
    };
    const profile = (p.scoring_profile ?? 'physical') as ScoringProfileName;
    // Inputs come only from data we hold; missing data scores 0 rather than being guessed.
    const r = scoreProduct({
      customerDemand: Math.min(1, Number(p.demand_hits) / 20),
      // Direct sales: A15 priced it at or above the category's minimum margin. Affiliate: the commission rate we hold.
      expectedContribution: p.direct_margin_ok ? 1 : p.commission != null ? Math.min(1, Number(p.commission) / 0.1) : 0,
      // Sold through a programme that approved us, or a supplier whose API we verified.
      merchantReliability: p.merchant_verified ? 1 : Number(p.partner_standing ?? 0),
      deliveryQuality: Number(p.in_stock) > 0 ? (p.delivery_known ? 1 : 0.7) : 0,
      // Return risk to US: an affiliate sale's returns are handled and paid by the merchant, so our risk is low (1 = low risk).
      // Direct sales carry real return risk with no history yet, so they score 0 here until return data exists.
      returnRisk: p.affiliate_only ? 1 : 0,
      // A08: price position among partner offers of the same product / real drop vs its own recent high.
      competitivePosition: Number(p.competitive_position ?? 0),
      dataQuality: Math.min(1, ((p.description?.length ?? 0) >= 200 ? 0.4 : 0) + Math.min(0.3, Number(p.specs) * 0.06) + (Number(p.images) > 0 ? 0.3 : 0)),
    }, checks, SCORING_PROFILES[profile], threshold);
    const status = r.blockedBy.length ? 'needs_review' : r.publishable ? 'active' : 'research';
    if (status === 'active') published++; else if (status === 'needs_review') review++; else research++;
    await ctx.db.query(
      `UPDATE products SET opportunity_score=$2, score_breakdown=$3, status=$4, updated_at=now(),
              published_at = CASE WHEN $4='active' AND published_at IS NULL THEN now() ELSE published_at END WHERE id=$1`,
      [p.id, r.score, JSON.stringify({ ...r.breakdown, blockedBy: r.blockedBy }), status],
    );
    await ctx.log('info', 'validated', { productId: p.id, score: r.score, status });
  }
  // Owner 16 Dec: "Make all products live". Our own products (supplier or print-on-demand, priced at or above their margin
  // floor, with a photo, not flagged by the safety/legal screen) are published even when their score is below the threshold:
  // the score is our own ranking, and the owner overrode it for own products. Flagged ones stay in review.
  const ownLive = await ctx.db.query(`UPDATE products p SET status='active', published_at=coalesce(p.published_at, now()), updated_at=now()
      WHERE p.status IN ('research','pending') AND p.merged_into IS NULL AND NOT p.is_synthetic
        AND coalesce(p.compliance->>'legal','true') <> 'false' AND coalesce(p.compliance->>'safety','true') <> 'false'
        AND EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)
        AND EXISTS (SELECT 1 FROM offers o WHERE o.product_id=p.id AND o.model IN ('dropship','print_on_demand')
                      AND o.price > 0 AND o.min_price IS NOT NULL AND o.price >= o.min_price AND o.status IN ('pending','active'))
      RETURNING p.id`);
  published += ownLive.rowCount ?? 0;
  // Offer activation: an offer goes live only when it can actually be acted on.
  // A published product whose only offers were still pending gets marked out_of_stock by A14; it must stay eligible, or it never comes back.
  const live = `(p.status='active' OR (p.status='out_of_stock' AND p.published_at IS NOT NULL))`;
  const aff = ctx.flags.AFFILIATE_ENABLED
    ? await ctx.db.query(`UPDATE offers o SET status='active' FROM products p WHERE p.id=o.product_id AND ${live} AND o.status='pending'
        AND o.model IN ('affiliate','software_affiliate','lead_gen') AND o.tracked_url LIKE 'https://%' AND o.price >= 0 RETURNING o.id`)
    : { rowCount: 0 };
  // Supplier-fulfilled offers go live only when direct selling is fully switched on (S7.6): the flag AND every readiness
  // item the owner confirms in Admin → Settings. Otherwise they stay (or go back to) pending, so the storefront never
  // shows a product the checkout would refuse.
  const rd = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='direct_sale_readiness'`)).rows[0]?.value ?? {};
  const supplierGateOpen = !!ctx.flags.DROPSHIPPING_ENABLED && !!rd.supplierOrderingVerified && !!rd.returnResponsibilityEstablished
    && !!rd.taxRequirementsAddressed && !!rd.fundingLimitsConfigured && Number(rd.maxOrderValueUsd) > 0;
  // Owner 16 Dec: "make all products live". Products show whatever the PayPal mode; the product page offers Buy now only
  // when real (live) payment works for that country, otherwise it says checkout is opening soon (public.controller).
  const withheld = supplierGateOpen ? { rowCount: 0 }
    : await ctx.db.query(`UPDATE offers SET status='pending' WHERE status='active' AND model IN ('dropship','print_on_demand') RETURNING id`);
  const directModels = supplierGateOpen ? ['dropship', 'print_on_demand', 'digital'] : ['digital'];
  const direct = await ctx.db.query(`UPDATE offers o SET status='active' FROM products p WHERE p.id=o.product_id AND ${live} AND o.status='pending'
      AND o.model = ANY($1::text[]) AND o.cost_breakdown IS NOT NULL AND o.price > 0 AND o.min_price IS NOT NULL AND o.price >= o.min_price RETURNING o.id`, [directModels]);
  const waitingAffiliate = ctx.flags.AFFILIATE_ENABLED ? 0 : Number((await ctx.db.query(`SELECT count(*) n FROM offers WHERE status='pending' AND model IN ('affiliate','software_affiliate','lead_gen')`)).rows[0].n);
  // New live products go into the sitemap on the next tick, not at tomorrow's scheduled SEO run.
  if (published > 0) await ctx.enqueueTask('A23', 'run_now', {}, `a23-after-a09-${ctx.now.toISOString().slice(0, 15)}`);
  return { specsAdded, specsChecked: bare.length, evaluated: rows.length, published, ownProductsPublishedByOwnerDecision: ownLive.rowCount, needsReview: review, keptInResearch: research, threshold, rescreened, clearedByRescreen: cleared,
    offersActivated: { affiliate: aff.rowCount, direct: direct.rowCount }, supplierOffersGate: supplierGateOpen ? 'open' : 'closed (DROPSHIPPING_ENABLED + Admin → Settings readiness)', supplierOffersWithdrawn: withheld.rowCount, affiliateOffersWaitingForAFFILIATE_ENABLED: waitingAffiliate };
};

// ─── A10 Categorisation (rule-based, explainable: categoriseProduct in @gacp/core) ───
export const productCategorisation: AgentHandler = async (ctx) => {
  const cats = (await ctx.db.query(`SELECT c.id, c.name, p.name parent FROM categories c JOIN categories p ON p.id=c.parent_id
      WHERE c.status='active'`)).rows as { id: string; name: string; parent: string }[];
  // Products still in research or needs_review are retried, so better keywords can place earlier misses.
  const { rows } = await ctx.db.query(`SELECT id, title, source_category FROM products WHERE category_id IS NULL AND merged_into IS NULL
      AND status IN ('research','needs_review','pending') ORDER BY updated_at LIMIT 500`);
  let assigned = 0;
  for (const p of rows) {
    const best = categoriseProduct(p.title, p.source_category, cats);
    if (best) { await ctx.db.query(`UPDATE products SET category_id=$2, status=CASE WHEN status='needs_review' AND coalesce((compliance->>'legal')::boolean,false) AND coalesce((compliance->>'safety')::boolean,false) THEN 'research' ELSE status END, updated_at=now() WHERE id=$1`, [p.id, best.id]); assigned++; }
    else await ctx.db.query(`UPDATE products SET status='needs_review', updated_at=now() WHERE id=$1 AND status='research'`, [p.id]);
  }
  // When the rules improve, products placed by older rules are re-checked (500 a run, resuming from a cursor). A product
  // moves only on clear evidence in its own title (see below), so a sensible existing choice is not overridden.
  const state = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='category_recheck'`)).rows[0]?.value ?? {};
  let recheck: { checked: number; moved: number; done: boolean; examples: string[] } = { checked: 0, moved: 0, done: true, examples: [] };
  if (Number(state.version ?? 1) < CATEGORY_RULES_VERSION || state.cursor) {
    const cursor = Number(state.version ?? 1) < CATEGORY_RULES_VERSION && !state.cursor ? '00000000-0000-0000-0000-000000000000' : String(state.cursor);
    const batch = (await ctx.db.query(`SELECT id, title, source_category, category_id FROM products WHERE category_id IS NOT NULL AND merged_into IS NULL
        AND id > $1 ORDER BY id LIMIT 500`, [cursor])).rows;
    recheck = { checked: batch.length, moved: 0, done: batch.length < 500, examples: [] };
    for (const p of batch) {
      const best = categoriseProduct(p.title, p.source_category, cats);
      // Only the product's own title counts as evidence here: a feed's broad category text ("Sports & Entertainment")
      // neither justifies a move nor protects a wrong placement.
      // A product moves when its title has words for another category and either none for its current one (including a
      // current category that is inactive or top-level, which the rules can't score) or clearly fewer (2+ points behind).
      if (!best || best.id === p.category_id || best.titleScore <= 0) continue;
      const current = best.titleScores.get(p.category_id) ?? 0;
      if (current > 0 && best.titleScore < current + 2) continue;
      await ctx.db.query(`UPDATE products SET category_id=$2, updated_at=now() WHERE id=$1`, [p.id, best.id]);
      recheck.moved++;
      if (recheck.examples.length < 5) recheck.examples.push(`${String(p.title).slice(0, 60)}: ${cats.find((c) => c.id === p.category_id)?.name ?? 'inactive category'} → ${best.name}`);
    }
    const next = recheck.done ? { version: CATEGORY_RULES_VERSION, cursor: null, finishedAt: ctx.now.toISOString() }
      : { version: Number(state.version ?? 1), cursor: batch[batch.length - 1].id };
    await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('category_recheck', $1::jsonb)
        ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ ...next, moved: Number(state.moved ?? 0) + recheck.moved })]);
  }
  // Newly categorised products can be priced (A15 needs the category's margins) and validated (A09) now, not hours later.
  if (assigned > 0) {
    const stamp = ctx.now.toISOString().slice(0, 16);
    const unpriced = Number((await ctx.db.query(`SELECT count(*) n FROM offers WHERE model IN ('dropship','print_on_demand') AND price = 0 AND cost_breakdown IS NOT NULL`)).rows[0].n);
    if (unpriced > 0) await ctx.enqueueTask('A15', 'run_now', {}, `a15-after-a10-${stamp}`);
    else await ctx.enqueueTask('A09', 'run_now', {}, `a09-after-a10-${stamp}`);
  }
  return { uncategorised: rows.length, assigned, recheck };
};

// ─── A11 Duplicate detection ───
export const duplicateDetection: AgentHandler = async (ctx) => {
  // 22 Dec: the old self-join of all products timed out once 1,350 products were published in a day. Now each run takes at
  // most 300 recently changed products and looks each one up through the title trigram index.
  const r = await ctx.db.query(
    `WITH recent AS (SELECT id, title, brand_id FROM products WHERE merged_into IS NULL AND updated_at > now() - interval '2 hours' ORDER BY updated_at DESC LIMIT 300)
     INSERT INTO duplicate_candidates (product_a, product_b, similarity)
     SELECT least(a.id, b.id), greatest(a.id, b.id), max(similarity(a.title, b.title))
       FROM recent a JOIN LATERAL (SELECT p.id, p.title FROM products p WHERE p.title % a.title AND p.id <> a.id AND p.merged_into IS NULL
                                     AND p.brand_id IS NOT DISTINCT FROM a.brand_id ORDER BY similarity(p.title, a.title) DESC LIMIT 5) b ON true
      WHERE similarity(a.title, b.title) >= 0.8
      GROUP BY 1, 2
     ON CONFLICT DO NOTHING RETURNING id`,
  );
  const open = Number((await ctx.db.query(`SELECT count(*) n FROM duplicate_candidates WHERE status='open'`)).rows[0].n);
  return { newCandidates: r.rowCount, openCandidates: open };
};

// ─── A15 Dynamic pricing ───
export const dynamicPricing: AgentHandler = async (ctx) => {
  // 24 Dec (owner: Singapore and Canada go ahead): own-product offers for every country the owner opened, from real freight quotes.
  // A failure here never stops the US repricing below.
  let countryOffers: Awaited<ReturnType<typeof syncCountryOffers>> | { error: string };
  try { countryOffers = await syncCountryOffers(ctx.db, ctx.env); }
  catch (e) { countryOffers = { error: (e as Error).message.slice(0, 200) }; await ctx.log('error', 'country offers failed', countryOffers); }
  const { rows } = await ctx.db.query(
    `SELECT o.id, o.product_id, o.model, o.price::float price, o.cost_breakdown, c.margin_key,
            (SELECT min(x.price)::float FROM offers x WHERE x.product_id=o.product_id AND x.id<>o.id AND x.status='active' AND x.country_code=o.country_code) competitor,
            EXISTS (SELECT 1 FROM offers x WHERE x.product_id=o.product_id AND x.model IN ('affiliate','software_affiliate') AND x.status='active') has_affiliate
       FROM offers o JOIN products p ON p.id=o.product_id LEFT JOIN categories c ON c.id=p.category_id
      WHERE o.model IN ('dropship','print_on_demand','digital') AND o.cost_breakdown IS NOT NULL`,
  );
  const results = { repriced: 0, suspended: 0, unchanged: 0, errors: 0, awaitingCategory: 0 };
  for (const o of rows) {
    try {
      const cb = o.cost_breakdown as { fixed: FixedCosts; rates: VariableRates; targetMargin: number | null; minimumMargin: number | null };
      if (cb.targetMargin == null || cb.minimumMargin == null) {
        // Feed-imported costs: margins come from the product's category (S10.3)
        // Print-on-demand items are personalised goods by nature, so their margin band is known even before A10 finds a category.
        // Supplier items whose category has no margin band use the accessories band (25-40%), so they are not left unpriced.
        const key = o.margin_key ?? (o.model === 'print_on_demand' ? 'personalised' : o.model === 'dropship' ? 'accessories' : null);
        const m = key ? DEFAULT_TARGET_MARGINS[key as string] : undefined;
        if (!m) { results.awaitingCategory++; continue; }
        cb.targetMargin = (m.min + m.max) / 2; cb.minimumMargin = m.min;
      }
      const d = decideDirectSale({ fixed: cb.fixed, rates: cb.rates, targetMargin: cb.targetMargin, minimumMargin: cb.minimumMargin, lowestCompetingPrice: o.competitor, affiliateAlternativeExists: o.has_affiliate });
      if (d.action === 'list') {
        if (Math.abs(d.price - o.price) >= 0.01) {
          await ctx.db.query(`UPDATE offers SET price=$2, min_price=$3, price_observed_at=now() WHERE id=$1`, [o.id, d.price, d.price]);
          await ctx.db.query(`INSERT INTO price_history (offer_id, price, currency_code, source) SELECT id, price, currency_code, 'dynamic-pricing' FROM offers WHERE id=$1`, [o.id]);
          // Back to A09 straight away (pending is scored first), rather than waiting for its turn in the rotation.
          await ctx.db.query(`UPDATE products SET status='pending' WHERE id=(SELECT product_id FROM offers WHERE id=$1) AND status='research'`, [o.id]);
          results.repriced++;
        } else {
          // Same price, but an offer priced before min_price existed still needs it, or A09 sees no margin (14 Dec: 9 supplier offers stuck).
          const fixed = await ctx.db.query(`UPDATE offers SET min_price=$2 WHERE id=$1 AND (min_price IS NULL OR min_price > price) RETURNING id`, [o.id, d.price]);
          if (fixed.rowCount) { await ctx.db.query(`UPDATE products SET status='pending' WHERE id=$1 AND status='research'`, [o.product_id]); results.repriced++; }
          else results.unchanged++;
        }
      } else {
        await ctx.db.query(`UPDATE offers SET status='suspended', min_price=$2 WHERE id=$1`, [o.id, d.minPrice]);
        await ctx.log('warn', `direct offer suspended: ${d.action}`, { offerId: o.id, reason: d.reason, fixed: sumFixed(cb.fixed), variable: sumVariable(cb.rates) });
        results.suspended++;
      }
    } catch (e) {
      results.errors++;
      await ctx.log('error', 'pricing failed', { offerId: o.id, error: (e as Error).message });
    }
  }
  if (results.repriced > 0 || ('listed' in countryOffers && countryOffers.listed > 0)) await ctx.enqueueTask('A09', 'run_now', {}, `a09-after-a15-${ctx.now.toISOString().slice(0, 16)}`);
  return { ...results, countryOffers };
};

// ─── A23 Technical SEO: indexability (S16.5) ───
export const technicalSeo: AgentHandler = async (ctx) => {
  const r = await ctx.db.query(
    `UPDATE products p SET indexable = (
        p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic
        AND (length(coalesce(p.description,'')) >= 120 OR (SELECT count(*) FROM product_specs s WHERE s.product_id=p.id) >= 2)
        AND EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)
        AND EXISTS (SELECT 1 FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.price > 0))
      WHERE p.indexable IS DISTINCT FROM (
        p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic
        AND (length(coalesce(p.description,'')) >= 120 OR (SELECT count(*) FROM product_specs s WHERE s.product_id=p.id) >= 2)
        AND EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)
        AND EXISTS (SELECT 1 FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.price > 0))
      RETURNING indexable`,
  );
  const counts = (await ctx.db.query(`SELECT count(*) FILTER (WHERE indexable) idx, count(*) FILTER (WHERE status='active') active FROM products`)).rows[0];
  const missingMeta = Number((await ctx.db.query(`SELECT count(*) n FROM articles a WHERE status='published' AND NOT EXISTS (SELECT 1 FROM seo_metadata m WHERE m.entity_type='article' AND m.entity_id=a.id::text)`)).rows[0].n);
  return { indexabilityChanged: r.rowCount, indexableProducts: Number(counts.idx), activeProducts: Number(counts.active), publishedArticlesMissingMetadata: missingMeta };
};

// ─── A56 Compliance monitor ───
export const complianceMonitor: AgentHandler = async (ctx) => {
  const digital = await ctx.db.query(
    `UPDATE products SET status='suspended', updated_at=now()
      WHERE product_type='digital' AND status='active' AND coalesce((compliance->>'distributionRights')::boolean,false)=false
      RETURNING id`,
  );
  const excluded = await ctx.db.query(
    `UPDATE products p SET status='suspended' FROM categories c WHERE p.category_id=c.id AND c.status='excluded' AND p.status='active' RETURNING p.id`,
  );
  const undisclosed = Number((await ctx.db.query(`SELECT count(*) n FROM social_posts WHERE status IN ('scheduled','published') AND disclosure_included = false`)).rows[0].n);
  await ctx.db.query(`UPDATE social_posts SET status='cancelled' WHERE status='scheduled' AND disclosure_included=false`);
  const legalEntity = await ctx.db.query(`SELECT value FROM system_settings WHERE key='legal_entity'`);
  if (!legalEntity.rows.length)
    await ctx.ownerAction({ kind: 'legal', title: 'Business legal details needed for policy pages', reason: 'Privacy Policy, Terms and Seller Information must name the legal operator and contact address', service: 'compliance', informationNeeded: 'Legal name, registered address, GSTIN (if registered), grievance officer contact (India IT Rules), support email', recommendedResponse: 'Enter in Admin → Compliance; have a lawyer review the generated policy drafts', commercialConsequence: 'Direct sales and some affiliate programmes cannot go live without these pages', dedupeKey: 'compliance:legal-entity' });
  return { digitalWithoutRightsSuspended: digital.rowCount, excludedCategoryProductsSuspended: excluded.rowCount, postsWithoutDisclosureCancelled: undisclosed };
};

// ─── A45 Retention: price-drop / back-in-stock alerts (S18) ───
// Only confirmed (double opt-in) alerts are emailed; each email carries a one-click stop link.
export const customerRetention: AgentHandler = async (ctx) => {
  const due = await ctx.db.query(
    `SELECT a.id, a.kind, a.email, a.target_price::float target, a.stop_token, p.title, p.slug,
            b.price::float best, b.currency_code
       FROM price_alerts a JOIN products p ON p.id=a.product_id AND p.status='active'
       LEFT JOIN LATERAL (SELECT o.price, o.currency_code FROM offers o WHERE o.product_id=a.product_id AND o.status='active'
               AND (a.country_code IS NULL OR o.country_code=a.country_code)
               AND (a.currency_code IS NULL OR o.currency_code=a.currency_code) ORDER BY o.price LIMIT 1) b ON true
      WHERE a.active AND a.confirmed_at IS NOT NULL AND a.email IS NOT NULL
        AND (a.last_notified_at IS NULL OR a.last_notified_at < now() - interval '24 hours') LIMIT 500`,
  );
  const site = ctx.env.SITE_URL ?? 'https://buysense.online'; const brand = ctx.env.BRAND_NAME ?? 'BuySense';
  let sent = 0, failed = 0, skipped = 0;
  for (const a of due.rows) {
    const hit = (a.kind === 'price_drop' && a.best != null && a.target != null && a.best <= a.target) || (a.kind === 'back_in_stock' && a.best != null);
    if (!hit) continue;
    const stop = `${site}/api/alerts/stop?token=${a.stop_token}`;
    const r = await sendMail(ctx.db, ctx.env, { kind: 'price_alert', to: a.email, relatedId: a.id, listUnsubscribe: stop,
      subject: a.kind === 'price_drop' ? `Price drop: ${a.title} is now ${a.best} ${a.currency_code}` : `Back in stock: ${a.title}`,
      text: `${a.title} is ${a.kind === 'price_drop' ? `now ${a.best} ${a.currency_code}, at or below your target of ${a.target}` : 'available again'}.\n\nSee current offers: ${site}/p/${a.slug}\n\nPrices come from partner stores and can change at any time.\n\nStop this alert: ${stop}\n\n${brand}`,
    });
    if (r.status === 'sent') { sent++; await ctx.db.query(`UPDATE price_alerts SET last_notified_at=now() WHERE id=$1`, [a.id]); }
    else if (r.status === 'failed') failed++; else skipped++;
  }
  if (failed) await ctx.log('warn', 'price alert emails failed', { failed });
  return { alertsChecked: due.rowCount, emailsSent: sent, emailsFailed: failed, emailsSkipped: skipped, emailDelivery: smtpConfig(ctx.env) ? 'configured' : 'awaiting SMTP_USER / SMTP_PASSWORD' };
};

// ─── A02 COO / A04 CTO ───
export const coo: AgentHandler = async (ctx) => {
  const r = (await ctx.db.query(
    `SELECT (SELECT count(*) FROM orders WHERE status='paid' AND NOT is_synthetic AND paid_at < now() - interval '2 hours') unforwarded,
            (SELECT count(*) FROM supplier_orders WHERE status='placed' AND placed_at < now() - interval '5 days') not_shipped,
            (SELECT count(*) FROM customer_enquiries WHERE status='open' AND created_at < now() - interval '24 hours') old_enquiries,
            (SELECT count(*) FROM returns WHERE status='requested' AND created_at < now() - interval '48 hours') pending_returns`,
  )).rows[0];
  if (Number(r.unforwarded) > 0)
    await ctx.ownerAction({ kind: 'risk', urgency: 'urgent', title: `${r.unforwarded} paid orders not forwarded to suppliers`, reason: 'Paid orders older than 2 hours without a supplier order', service: 'orders', recommendedResponse: 'Check supplier integration status in Admin → Direct orders', dedupeKey: `coo:unforwarded:${ctx.now.toISOString().slice(0, 13)}` });
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
};

export const cto: AgentHandler = async (ctx) => {
  const r = await ctx.db.query(
    `SELECT agent_code, count(*) failures FROM agent_runs WHERE status='failed' AND started_at > now() - interval '6 hours' GROUP BY agent_code ORDER BY 2 DESC`,
  );
  const dbSize = (await ctx.db.query(`SELECT pg_database_size(current_database())::bigint b`)).rows[0].b;
  return { failuresLast6h: r.rows, databaseBytes: Number(dbSize) };
};

// ─── A53 Database maintenance ───
export const databaseManagement: AgentHandler = async (ctx) => {
  await ctx.db.query('ANALYZE');
  const bloat = await ctx.db.query(
    `SELECT relname, n_dead_tup, n_live_tup FROM pg_stat_user_tables WHERE n_dead_tup > 10000 AND n_dead_tup > n_live_tup * 0.2 ORDER BY n_dead_tup DESC LIMIT 10`,
  );
  const unusedIdx = await ctx.db.query(`SELECT count(*) n FROM pg_stat_user_indexes WHERE idx_scan = 0`);
  const retention = await ctx.db.query(`DELETE FROM agent_logs WHERE logged_at < now() - interval '90 days'`);
  return { analyzed: true, tablesNeedingVacuum: bloat.rows, indexesNeverScanned: Number(unusedIdx.rows[0].n), oldLogsDeleted: retention.rowCount };
};

// ─── A55 Defensive security ───
// Hourly (15 Dec 2026, owner: "check for this type of threats in future"). Reads what the site shield and the auth
// controller record (security_events, audit_logs, affiliate_clicks.ip_hash), excludes click bursts from shopper counts,
// and raises an owner action only for things that need a person. Routine scanner noise is reported, not escalated.
export const CLICK_BURST_PER_HOUR = 20;
export const defensiveSecurity: AgentHandler = async (ctx) => {
  const day = ctx.now.toISOString().slice(0, 10);
  const r = (await ctx.db.query(
    `SELECT (SELECT count(*) FROM users WHERE is_admin AND NOT mfa_enabled AND deleted_at IS NULL) admins_without_mfa,
            (SELECT count(*) FROM audit_logs WHERE action='login_failed' AND at > now() - interval '1 day') failed_logins_24h,
            (SELECT count(*) FROM audit_logs WHERE action='mfa_failed' AND at > now() - interval '1 day') failed_mfa_24h,
            (SELECT count(*) FROM payment_events WHERE signature_verified = false AND received_at > now() - interval '1 day') unverified_webhooks_24h,
            (SELECT count(*) FROM sessions WHERE revoked_at IS NULL AND expires_at < now()) expired_sessions,
            (SELECT count(*) FROM security_events WHERE kind='probe' AND at > now() - interval '1 day') probes_24h,
            (SELECT count(DISTINCT ip_hash) FROM security_events WHERE kind='probe' AND at > now() - interval '1 day') probe_sources_24h,
            (SELECT count(*) FROM security_events WHERE kind='ip_blocked' AND at > now() - interval '1 day') sources_blocked_24h,
            (SELECT count(*) FROM security_events WHERE kind='rate_limited' AND at > now() - interval '1 day') rate_limited_24h,
            (SELECT count(*) FROM security_events WHERE kind IN ('login_locked','mfa_locked') AND at > now() - interval '1 day') lockouts_24h`,
  )).rows[0];
  // Click bursts: one source clicking many shop links within an hour is a program, not a shopper (the 14 Dec burst:
  // 134 clicks in 41 minutes). Mark them as bot clicks so they never count, and tell the owner once a day.
  const bursts = (await ctx.db.query(
    `WITH b AS (SELECT ip_hash, date_trunc('hour', clicked_at) h, count(*) n FROM affiliate_clicks
                 WHERE ip_hash IS NOT NULL AND NOT internal AND clicked_at > now() - interval '1 day'
                 GROUP BY 1, 2 HAVING count(*) >= $1)
     UPDATE affiliate_clicks c SET is_bot = true, ua_class = coalesce(c.ua_class, 'burst')
       FROM b WHERE c.ip_hash = b.ip_hash AND date_trunc('hour', c.clicked_at) = b.h AND NOT c.is_bot
     RETURNING c.ip_hash`, [CLICK_BURST_PER_HOUR])).rows;
  const burstSources = new Set(bursts.map((x) => x.ip_hash)).size;
  await ctx.db.query(`DELETE FROM sessions WHERE expires_at < now() - interval '7 days'`);
  await ctx.db.query(`DELETE FROM security_events WHERE at < now() - interval '90 days'`);
  const n = (k: string) => Number(r[k]);
  if (n('admins_without_mfa') > 0)
    await ctx.ownerAction({ kind: 'risk', urgency: 'urgent', title: 'Admin account without two-factor authentication', reason: 'Every administrator must enrol TOTP MFA (S27)', service: 'security', recommendedResponse: 'Sign in to Admin and enrol an authenticator app', dedupeKey: 'security:admin-mfa' });
  if (n('lockouts_24h') > 0 || n('failed_logins_24h') > 20 || n('failed_mfa_24h') > 5)
    await ctx.ownerAction({ kind: 'risk', urgency: 'critical', title: 'Someone is trying to sign in to Admin',
      reason: `${n('failed_logins_24h')} failed passwords, ${n('failed_mfa_24h')} wrong 2FA codes and ${n('lockouts_24h')} lockouts in 24 h. Lockouts stop guessing automatically.`,
      service: 'security', recommendedResponse: 'If this was not you: tell Claude so the admin password can be changed, and keep your authenticator app private. Guessing is already blocked after a few tries.',
      dedupeKey: `security:bruteforce:${day}` });
  if (burstSources > 0)
    await ctx.ownerAction({ kind: 'risk', urgency: 'normal', title: 'Automated click burst excluded from shopper clicks',
      reason: `${bursts.length} clicks from ${burstSources} source(s) came at ${CLICK_BURST_PER_HOUR}+ per hour. They are now counted as bot clicks, not shoppers. No action needed unless it keeps happening.`,
      service: 'security', dedupeKey: `security:click-burst:${day}` });
  if (n('probes_24h') > 500 || n('rate_limited_24h') > 50)
    await ctx.ownerAction({ kind: 'risk', urgency: 'normal', title: 'Heavy scanning or flooding of the site',
      reason: `${n('probes_24h')} scanner probes from ${n('probe_sources_24h')} sources and ${n('rate_limited_24h')} rate-limit hits in 24 h. They were refused or blocked automatically.`,
      service: 'security', recommendedResponse: 'No action needed unless the site slows down. If it does, consider putting the domain behind Cloudflare (free plan).',
      dedupeKey: `security:scanning:${day}` });
  return { ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)])), burst_clicks_excluded: bursts.length, burst_sources: burstSources };
};
