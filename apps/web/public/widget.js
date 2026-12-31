/*! BuySense widgets loader (free). https://buysense.online/widgets
 * Usage: <div data-buysense-widget="price" data-product="product-slug"></div>
 *        <script async src="https://buysense.online/widget.js"></script>
 * Widgets: price (data-product), compare (data-products="a,b"), recommend (data-query, data-country, data-max),
 *          budget, quote, sourcing, watch (data-query). Optional: data-currency, data-country.
 * Each widget is an iframe from buysense.online: no cookies or scripts of ours run on your page beyond this loader. */
(function () {
  'use strict';
  var BASE = (document.currentScript && document.currentScript.src) ? new URL(document.currentScript.src).origin : 'https://buysense.online';
  var SLUG = /^[a-z0-9-]{1,200}$/;
  var n = 0;
  function src(el) {
    var t = el.getAttribute('data-buysense-widget'); var d = el.dataset; var q = new URLSearchParams();
    if (d.currency && /^[A-Z]{3}$/.test(d.currency)) q.set('currency', d.currency);
    if (d.country && /^[A-Z]{2}$/.test(d.country)) q.set('country', d.country);
    if (t === 'price') { if (!SLUG.test(d.product || '')) return null; return { path: '/embed/price/' + d.product, q: q }; }
    if (t === 'compare') { var list = String(d.products || '').split(',').map(function (s) { return s.trim(); }).filter(function (s) { return SLUG.test(s); }).slice(0, 4); if (list.length < 2) return null; q.set('p', list.join(',')); return { path: '/embed/compare', q: q }; }
    if (t === 'recommend') { if (!d.query) return null; q.set('q', String(d.query).slice(0, 120)); if (d.max) q.set('max', d.max); if (d.count) q.set('n', d.count); return { path: '/embed/recommend', q: q }; }
    if (t === 'watch') { if (d.query) q.set('q', String(d.query).slice(0, 300)); return { path: '/embed/watch', q: q }; }
    if (t === 'budget' || t === 'quote' || t === 'sourcing') return { path: '/embed/' + t, q: q };
    return null;
  }
  function mount(el) {
    if (el.getAttribute('data-buysense-mounted')) return;
    var s = src(el); if (!s) return;
    var id = 'bsw' + (++n); s.q.set('wid', id);
    var f = document.createElement('iframe');
    f.src = BASE + s.path + '?' + s.q.toString();
    f.title = 'BuySense ' + el.getAttribute('data-buysense-widget') + ' widget';
    f.loading = 'lazy'; f.setAttribute('data-bsw', id);
    f.style.cssText = 'width:100%;max-width:' + (el.dataset.width || '640px') + ';height:' + (el.dataset.height || '360px') + ';border:1px solid #e3e8ee;border-radius:12px;background:#fff';
    el.setAttribute('data-buysense-mounted', '1'); el.appendChild(f);
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== BASE || !e.data || e.data.type !== 'buysense:height' || !e.data.id) return;
    var f = document.querySelector('iframe[data-bsw="' + String(e.data.id).replace(/[^a-z0-9]/gi, '') + '"]');
    var h = Number(e.data.height); if (f && h > 50 && h < 4000) f.style.height = h + 'px';
  });
  function scan() { var els = document.querySelectorAll('[data-buysense-widget]'); for (var i = 0; i < els.length; i++) mount(els[i]); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
