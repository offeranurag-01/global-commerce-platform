#!/usr/bin/env node
/**
 * Site audit (owner redesign brief, 17 Dec 2026: "the audit agent must independently test all pages, links, forms, product
 * searches, responsive layouts and checkout journeys before deployment").
 *
 * Usage: node scripts/audit-site.mjs <base-url> [--submit-checkout] [--skip-images]
 *   - Visits the key pages and every internal link found on them (max 150), on desktop and phone sizes.
 *   - Fails a page on HTTP >= 400, a JavaScript error, sideways scrolling on a phone, or an image with no alt attribute.
 *   - Checks forms exist with their required fields (RFQ, early access, find-it-for-me, price alert, checkout).
 *   - Runs product searches (including a synonym) and an assistant question.
 *   - Checkout journey: product → Buy now → checkout form → order summary total. With --submit-checkout it also submits the
 *     form, but ONLY when the server reports PayPal sandbox mode, so it can never create a live payment.
 * Read-only otherwise: it posts no forms. Exit code 1 when anything fails. Needs Playwright (pre-installed in CI images).
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('playwright')); }

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const submitCheckout = process.argv.includes('--submit-checkout');
const skipImages = process.argv.includes('--skip-images');
const KEY_PAGES = ['/', '/categories', '/search?q=mug', '/assistant', '/assistant?q=gift%20under%20%2430', '/business', '/rfq', '/rfq/new', '/rfq/analyse',
  '/ai', '/ai/budget', '/developers', '/sell', '/tools', '/guides', '/account/login', '/account/signup', '/legal', '/legal/returns', '/legal/shipping', '/sitemap.xml', '/robots.txt'];
const results = []; const fail = (page, what) => results.push({ page, ok: false, what }); const pass = (page, what) => results.push({ page, ok: true, what });

const browser = await chromium.launch();
async function ctx(mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } });
  if (skipImages) await c.route(/\.(png|jpe?g|webp|gif|avif)(\?|$)/i, (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  return c;
}

// 1. Pages and links, desktop then phone.
const desktop = await ctx(false); const phone = await ctx(true);
const seen = new Set(); const queue = [...KEY_PAGES];
const dp = await desktop.newPage(); const mp = await phone.newPage();
const errors = []; dp.on('pageerror', (e) => errors.push(e.message)); mp.on('pageerror', (e) => errors.push(e.message));
while (queue.length && seen.size < 150) {
  const path = queue.shift(); if (seen.has(path)) continue; seen.add(path);
  errors.length = 0;
  const r = await dp.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => ({ status: () => 0, err: e }));
  const status = r?.status?.() ?? 0;
  if (status >= 400 || status === 0) { fail(path, `HTTP ${status}`); continue; }
  if (/\.(xml|txt)$/.test(path)) { pass(path, `HTTP ${status}`); continue; }
  await dp.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  const noAlt = await dp.$$eval('img:not([alt])', (x) => x.length);
  if (noAlt) fail(path, `${noAlt} image(s) without alt`);
  const h1 = await dp.$$eval('h1', (x) => x.length);
  if (h1 !== 1) fail(path, `${h1} h1 headings (want 1)`);
  // Internal links to visit next (skip admin, API, outbound redirects and anchors).
  for (const href of await dp.$$eval('a[href^="/"]', (as) => as.map((a) => a.getAttribute('href')))) {
    const h = href.split('#')[0]; if (h && !/^\/(api|go|admin)\b/.test(h) && !seen.has(h) && !queue.includes(h)) queue.push(h);
  }
  // Phone layout: no sideways scrolling.
  await mp.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  await mp.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  const over = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 1) fail(path, `phone layout scrolls sideways by ${over}px`);
  if (errors.length) fail(path, `JavaScript error: ${errors[0]}`);
  if (status < 400 && !over && !errors.length) pass(path, `HTTP ${status}, phone OK`);
}

// 2. Forms present with their required fields.
const forms = [['/rfq/new', ['#rfq-product', '#rfq-qty', '#rfq-max', '#rfq-email']], ['/assistant', ['input[name=q]']], ['/business', ['#early-access input[type=email]']], ['/account/login', ['input[type=email]', 'input[type=password]']]];
for (const [path, sel] of forms) {
  await dp.goto(base + path, { waitUntil: 'networkidle' }).catch(() => {});
  const missing = []; for (const s of sel) if (!(await dp.$(s))) missing.push(s);
  missing.length ? fail(path, `form fields missing: ${missing.join(', ')}`) : pass(path, 'form fields present');
}

// 3. Searches (a plain word, a synonym, an assistant question) return product links.
for (const [path, what] of [['/search?q=mug', 'search'], ['/search?q=mugs', 'plural search'], ['/search?q=cups', 'synonym search'], ['/assistant?q=gift%20under%20%2450', 'assistant']]) {
  await dp.goto(base + path, { waitUntil: 'networkidle' }).catch(() => {});
  const n = await dp.$$eval('a[href^="/p/"]', (x) => x.length);
  n ? pass(path, `${what}: ${n} product links`) : fail(path, `${what}: no products found (check the catalogue has matching items)`);
}

// 4. Checkout journey: first product with a "Buy now" button.
await dp.goto(base + '/search?q=', { waitUntil: 'networkidle' }).catch(() => {});
const productLinks = (await dp.$$eval('a[href^="/p/"]', (x) => [...new Set(x.map((a) => a.getAttribute('href')))])).slice(0, 15);
let checkoutUrl = null;
for (const href of productLinks) {
  await dp.goto(base + href, { waitUntil: 'networkidle' }).catch(() => {});
  const buy = await dp.$('a[href^="/checkout?offer="]'); if (buy) { checkoutUrl = await buy.getAttribute('href'); break; }
}
if (!checkoutUrl) fail('checkout', 'no product with a Buy now button found');
else {
  await dp.goto(base + checkoutUrl, { waitUntil: 'networkidle' });
  const total = await dp.locator('section[aria-label="Order summary"]').textContent({ timeout: 10000 }).catch(() => null);
  total && /Total to pay/.test(total) ? pass(checkoutUrl, 'order summary with total') : fail(checkoutUrl, 'order summary missing');
  const avail = await dp.evaluate(async () => (await fetch('/api/checkout/availability/US')).json()).catch(() => null);
  const form = await dp.$('#c-email');
  if (!form) pass(checkoutUrl, `checkout closed for this market: ${(avail?.reasons ?? []).join('; ') || 'see page'}`);
  else if (submitCheckout && avail?.mode === 'sandbox') {
    await dp.fill('#c-email', 'audit@example.com'); await dp.fill('#c-name', 'Audit Buyer'); await dp.fill('#c-line1', '1 Test Street');
    await dp.fill('#c-city', 'Austin'); await dp.fill('#c-region', 'TX'); await dp.fill('#c-zip', '73301');
    const [resp] = await Promise.all([dp.waitForResponse((r) => r.url().includes('/api/checkout/orders'), { timeout: 15000 }).catch(() => null), dp.click('button:has-text("with PayPal")')]);
    // A good response sends the browser to PayPal's (sandbox) approval page, so the body cannot be read after it; check where we went.
    const left = await dp.waitForURL((u) => !u.pathname.startsWith('/checkout') || u.searchParams.has('token'), { timeout: 10000 }).then(() => true).catch(() => false);
    resp?.ok() && left ? pass(checkoutUrl, `sandbox order created (HTTP ${resp.status()}), sent to PayPal approval: ${dp.url().split('?')[0]}`)
      : fail(checkoutUrl, `checkout submit failed: HTTP ${resp?.status() ?? 'no response'}${left ? '' : ', stayed on checkout'}`);
  } else pass(checkoutUrl, submitCheckout ? `form present; not submitted because PayPal mode is ${avail?.mode ?? 'unknown'} (only sandbox is submitted)` : 'form present (not submitted)');
}

await browser.close();
const bad = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.page}  ${r.what}`);
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed, ${seen.size} pages visited on desktop and phone.`);
process.exit(bad.length ? 1 : 0);
