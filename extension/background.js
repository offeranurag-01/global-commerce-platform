/* BuySense extension service worker: the only part that talks to the network, and only to buysense.online. */
const BASE = 'https://buysense.online';
const get = async (path) => { const r = await fetch(BASE + path, { credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.type !== 'buysense:lookup' || typeof msg.q !== 'string') return false;
  const q = new URLSearchParams({ q: msg.q.slice(0, 120), sort: 'recommended' });
  if (/^[A-Z]{2}$/.test(msg.country || '')) q.set('country', msg.country);
  get('/api/catalog/search?' + q)
    .then(async (d) => {
      const results = (d.results || []).slice(0, 3);
      // Price history for the closest match only (one extra call), so the panel can show the recorded low and high.
      let history = [];
      if (results[0]) history = await get('/api/catalog/products/' + encodeURIComponent(results[0].slug) + '/price-history').catch(() => []);
      reply({ ok: true, results, history: Array.isArray(history) ? history.slice(0, 120) : [] });
    })
    .catch((e) => reply({ ok: false, error: String(e && e.message || e) }));
  return true; // async reply
});
