/**
 * Site shield (S27, 15 Dec 2026; owner: "check for this type of threats in future and secure the website").
 * Runs in front of the whole site (pages, API, /go):
 *  - security headers on every response (the API already had helmet; pages had only frame-deny);
 *  - scanner probes (/.env, /.git, /wp-admin, *.php, ...) get a fast 404 and are recorded; a source that probes
 *    PROBE_BLOCK_AFTER times in 10 minutes is blocked for BLOCK_MINUTES;
 * SHIELD_ENFORCE=false keeps headers and probe 404s/logging but turns off blocking and limits (emergency switch).
 *  - a generous per-IP request ceiling (SITE_RATE_LIMIT_PER_MINUTE, default 300) stops floods without touching shoppers.
 * The site's own server-side renders (x-internal-render token) and static assets are never limited.
 * IPs are kept in memory only for the counting window; stored events carry a keyed hash, never the IP.
 */
import { timingSafeEqual } from 'node:crypto';
import { ipHash, recordSecurityEvent } from '@gacp/db';

// Paths no BuySense page uses; asking for them is a vulnerability scan, not a shopper.
export const PROBE = /(^|\/)(\.env|\.git|\.svn|\.hg|\.aws|\.ssh|\.DS_Store|\.htaccess|\.htpasswd|wp-admin|wp-login|wp-content|wp-includes|wp-json|xmlrpc\.php|phpmyadmin|pma|myadmin|cgi-bin|server-status|server-info|actuator|vendor\/phpunit|boaform|HNAP1|owa|ecp|autodiscover|telescope|_ignition|debug\/default|config\.(json|php|yml|yaml)|web\.config|backup|dump\.sql|database\.sql|id_rsa|shell|eval-stdin)(\/|$|\.|\?)|\.(php\d?|asp|aspx|jsp|cgi|env|ini|sql|bak|old|swp)$/i;
// If the host's proxy ever hides visitors' addresses, every request would share one private IP; never limit or block
// those, or one scanner could lock out every shopper. (A55 reports when most traffic arrives from such addresses.)
export const PRIVATE_IP = /^(::ffff:)?(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)|^::1$|^f[cd][0-9a-f]{2}:|^unknown$/i;
const STATIC = /^\/(_next\/static|_next\/image|favicon|icons?\/|brand\/|robots\.txt|sitemap)/;

export function shield({ db, env = process.env, now = () => Date.now() } = {}) {
  const perMin = Math.max(30, Number(env.SITE_RATE_LIMIT_PER_MINUTE ?? 300));
  const probeBlockAfter = Math.max(2, Number(env.PROBE_BLOCK_AFTER ?? 5));
  const blockMs = Math.max(1, Number(env.BLOCK_MINUTES ?? 60)) * 60_000;
  const hits = new Map();    // ip -> { start, n }
  const probes = new Map();  // ip -> { start, n }
  const blocked = new Map(); // ip -> until
  let pending = [];
  const log = (e) => { if (pending.length < 500) pending.push(e); };
  const flush = async () => {
    const batch = pending; pending = [];
    for (const e of batch) await recordSecurityEvent(db, e).catch((err) => console.error('[shield]', err.message));
  };
  const timer = setInterval(() => { void flush(); }, 15_000); timer.unref?.();
  const sweep = setInterval(() => {
    const t = now();
    for (const [k, v] of hits) if (t - v.start > 60_000) hits.delete(k);
    for (const [k, v] of probes) if (t - v.start > 600_000) probes.delete(k);
    for (const [k, until] of blocked) if (until < t) blocked.delete(k);
  }, 60_000); sweep.unref?.();

  const internalRender = (req) => {
    const token = env.INTERNAL_API_TOKEN ?? process.env.INTERNAL_API_TOKEN; const got = req.get('x-internal-render');
    return !!(token && got && got.length === token.length && timingSafeEqual(Buffer.from(got), Buffer.from(token)));
  };
  const bump = (map, ip, windowMs) => {
    const t = now(); const v = map.get(ip);
    if (!v || t - v.start > windowMs) { const n = { start: t, n: 1 }; map.set(ip, n); return n; }
    v.n++; return v;
  };

  const middleware = (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups'); // PayPal checkout opens a popup
    // Free widgets under /embed may be framed by any website (owner 18 Dec 2026); every other page may not.
    const embeddable = req.path === '/embed' || req.path.startsWith('/embed/');
    res.setHeader('Content-Security-Policy', `frame-ancestors ${embeddable ? '*' : "'none'"}; base-uri 'self'; object-src 'none'`);
    if (env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

    if (internalRender(req) || req.path === '/health' || req.path === '/api/health') return next();
    const ip = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
    const enforce = env.SHIELD_ENFORCE !== 'false' && !PRIVATE_IP.test(ip);
    const until = blocked.get(ip);
    if (enforce && until && until > now()) { res.setHeader('Retry-After', String(Math.ceil((until - now()) / 1000))); return res.status(403).type('text').send('Forbidden'); }

    if (PROBE.test(req.path)) {
      const p = bump(probes, ip, 600_000);
      const h = ipHash(ip, env);
      log({ kind: 'probe', ipHash: h, path: req.path, ua: req.get('user-agent') ?? null });
      if (enforce && p.n >= probeBlockAfter && !blocked.has(ip)) {
        blocked.set(ip, now() + blockMs);
        log({ kind: 'ip_blocked', ipHash: h, path: req.path, ua: req.get('user-agent') ?? null, detail: { reason: 'probes', probes: p.n, minutes: blockMs / 60_000 } });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).type('text').send('Not found');
    }

    if (!enforce || STATIC.test(req.path)) return next();
    const r = bump(hits, ip, 60_000);
    if (r.n > perMin) {
      if (r.n === perMin + 1) log({ kind: 'rate_limited', ipHash: ipHash(ip, env), path: req.path, ua: req.get('user-agent') ?? null, detail: { limitPerMinute: perMin } });
      res.setHeader('Retry-After', '60');
      return res.status(429).type('text').send('Too many requests. Please wait a minute.');
    }
    next();
  };
  return { middleware, flush, stop: () => { clearInterval(timer); clearInterval(sweep); }, blockedCount: () => blocked.size };
}
