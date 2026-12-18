/* BuySense extension service worker: the only part that talks to the network, and only to buysense.online. */
importScripts('lib.js');
const L = globalThis.BuySenseLib;
const BASE = 'https://buysense.online';
const CLOSE = 0.6; // at least 60% of the product's key words must be in a BuySense title to count as a comparison
const get = async (path) => { const r = await fetch(BASE + path, { credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.type !== 'buysense:lookup' || typeof msg.q !== 'string') return false;
  const q = new URLSearchParams({ q: msg.q.slice(0, 120), sort: 'recommended' });
  if (/^[A-Z]{2}$/.test(msg.country || '')) q.set('country', msg.country);
  get('/api/catalog/search?' + q)
    .then(async (d) => {
      const results = (d.results || []).filter((r) => L.matchScore(msg.q, r.title) >= CLOSE).slice(0, 3);
      if (!results.length) {
        // Owner 18 Dec: no comparison yet -> hand the product to BuySense's product agents and tell the shopper when to expect it.
        const research = await fetch(BASE + '/api/catalog/research', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query: msg.q.slice(0, 200), ...(/^[A-Z]{2}$/.test(msg.country || '') ? { country: msg.country } : {}) }) })
          .then((r) => (r.ok ? r.json() : null)).catch(() => null);
        return reply({ ok: true, results: [], history: [], research });
      }
      // Price history for the closest match only (one extra call), so the panel can show the recorded low and high.
      let history = await get('/api/catalog/products/' + encodeURIComponent(results[0].slug) + '/price-history').catch(() => []);
      reply({ ok: true, results, history: Array.isArray(history) ? history.slice(0, 120) : [] });
    })
    .catch((e) => reply({ ok: false, error: String(e && e.message || e) }));
  return true; // async reply
});
