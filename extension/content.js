/* BuySense extension content script: on product pages of any shop (known stores, or pages with schema.org/Open Graph
 * product data) it reads the product you are viewing (title, brand, price) and shows a small
 * BuySense panel with other offers. It never changes the store's page, links or prices, never adds affiliate tags to the
 * store, and sends only the product title (shortened) and country to buysense.online. Turn it off in the popup. */
(function () {
  'use strict';
  const L = globalThis.BuySenseLib; if (!L) return;
  const BASE = 'https://buysense.online';
  const host = location.hostname;
  const country = L.countryFor(host);

  function readProduct() {
    const ld = L.productFromJsonLd([...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent || ''));
    // Any website (owner 18 Dec): on stores we don't know, act only on pages that say they are product pages.
    const meta = { ogType: (document.querySelector('meta[property="og:type"]') || {}).content, priceAmount: (document.querySelector('meta[property="product:price:amount"], meta[property="og:price:amount"]') || {}).content,
      itemtypeProduct: !!document.querySelector('[itemtype$="schema.org/Product"]') };
    if (!L.knownStore(host) && !L.looksLikeProduct(ld, meta)) return null;
    const pick = (sel) => { for (const s of sel) { const el = document.querySelector(s); const t = el && (el.getAttribute('content') || el.textContent || '').trim(); if (t) return t; } return ''; };
    const title = (ld && ld.title) || pick(['#productTitle', 'h1[itemprop="name"]', 'h1.product-title', 'h1[data-testid="product-title"]', 'meta[property="og:title"]', 'h1']);
    const priceText = pick(['#corePrice_feature_div .a-offscreen', '.a-price .a-offscreen', '[itemprop="price"]', '[data-testid="customer-price"]', '[data-test="product-price"]', '.x-price-primary', 'meta[property="product:price:amount"]']);
    const price = (ld && ld.price) || L.parsePrice(priceText);
    const currency = (ld && ld.currency) || L.currencyFor(priceText, country);
    return title && title.length >= 6 ? { title: title.slice(0, 300), brand: ld && ld.brand, price, currency } : null;
  }

  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (children || []).forEach((c) => c && e.appendChild(c));
    return e;
  }
  const fmt = (n, c) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c }).format(n); } catch (e) { return c + ' ' + Number(n).toFixed(2); } };
  const link = (path, text) => el('a', { href: BASE + path + (path.includes('?') ? '&' : '?') + 'utm_source=extension', target: '_blank', rel: 'noopener', text });

  function render(p, data) {
    if (document.getElementById('buysense-ext-root')) return;
    const root = el('div', { id: 'buysense-ext-root' }); const shadow = root.attachShadow({ mode: 'closed' });
    const style = el('style', { text: ':host{all:initial}.box{position:fixed;right:16px;bottom:16px;z-index:2147483646;font:13px/1.4 system-ui,sans-serif;color:#0b2033}.pill{background:#0b2033;color:#fff;border:0;border-radius:999px;padding:8px 14px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.25);font:600 13px system-ui}.card{width:300px;background:#fff;border:1px solid #d6dde5;border-radius:12px;padding:12px;box-shadow:0 8px 28px rgba(0,0,0,.2);margin-bottom:8px}.row{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid #eef1f4}a{color:#0f766e;text-decoration:none;font-weight:600}.t{max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.m{color:#5b6b7b;font-size:11px}.x{float:right;border:0;background:none;cursor:pointer;font-size:16px;color:#5b6b7b}' });
    const results = data.results || [];
    const same = results.filter((r) => r.currency_code === p.currency);
    const cheaper = p.price ? same.filter((r) => r.price < p.price) : [];
    const label = !results.length ? (data.research ? 'BuySense: comparison coming' : 'BuySense: watch this price') : cheaper.length ? `BuySense: from ${fmt(Math.min(...cheaper.map((r) => r.price)), p.currency)}` : `BuySense: ${results.length} offer${results.length > 1 ? 's' : ''} to compare`;
    const card = el('div', { class: 'card', hidden: '' });
    const close = el('button', { class: 'x', 'aria-label': 'Close', text: '×' }); close.onclick = () => { card.hidden = true; };
    card.appendChild(close); card.appendChild(el('strong', { text: 'BuySense' }));
    if (results.length) {
      card.appendChild(el('div', { class: 'm', text: 'Similar products on BuySense (live offers we have checked; match may not be exact):' }));
      results.forEach((r) => card.appendChild(el('div', { class: 'row' }, [link('/p/' + r.slug, r.title), el('span', { text: fmt(r.price, r.currency_code) })])).firstChild.classList.add('t'));
      const lows = (data.history || []).map((h) => h.price).filter((n) => n > 0);
      if (lows.length) card.appendChild(el('div', { class: 'm', text: `Price history of the top match: low ${fmt(Math.min(...lows), results[0].currency_code)}, high ${fmt(Math.max(...lows), results[0].currency_code)}. ` }, [link('/p/' + results[0].slug + '#history', 'Buy now or wait?')]));
      card.appendChild(el('div', { class: 'row' }, [link('/search?q=' + encodeURIComponent(L.searchQuery(p.title, p.brand)), 'Cheaper alternatives'), link('/p/' + results[0].slug + '#offers', 'Delivery & total cost')]));
    } else {
      // No close match yet (owner 18 Dec): the product went to BuySense's product agents; show when to expect a comparison.
      const r = data.research;
      const when = r && r.expectedBy ? new Date(r.expectedBy).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : null;
      card.appendChild(el('div', { class: 'm', text: when
        ? `We don't compare this product yet. Our product agents are now researching it at partner stores and suppliers. Expected by ${when}. If none of our stores or suppliers has it, we will not invent a comparison.`
        : 'No matching offers on BuySense yet.' }));
      if (r && r.checkUrl) card.appendChild(el('div', { class: 'row' }, [link('/search?q=' + encodeURIComponent(r.keyword), 'Check the comparison later')]));
    }
    const watch = '/watch?q=' + encodeURIComponent(L.searchQuery(p.title, p.brand)) + (p.price ? '&max=' + Math.floor(p.price) : '');
    card.appendChild(el('div', { class: 'row' }, [link(watch, results.length ? 'Price-drop alert (Price Watch)' : 'Email me when it is compared')]));
    card.appendChild(el('div', { class: 'm', text: 'BuySense may earn a commission from some stores; it never changes the order.' }));
    const pill = el('button', { class: 'pill', text: label }); pill.onclick = () => { card.hidden = !card.hidden; };
    shadow.appendChild(style); shadow.appendChild(el('div', { class: 'box' }, [card, pill]));
    document.documentElement.appendChild(root);
  }

  function lookup(p) {
    const q = L.searchQuery(p.title, p.brand); if (q.length < 3) return;
    chrome.runtime.sendMessage({ type: 'buysense:lookup', q, country }, (res) => { if (res && res.ok) render(p, res); });
  }
  chrome.storage.local.get({ enabled: true }, (s) => {
    if (!s.enabled) return;
    const p = readProduct(); if (p) lookup(p);
  });
  // "Compare this page" in the popup: works on any page, even one that is not marked up as a product.
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'buysense:compare-page' || document.getElementById('buysense-ext-root')) return;
    const p = readProduct() || { title: (document.title || '').slice(0, 300), brand: null, price: null, currency: L.currencyFor('', country) };
    if (p.title.length >= 3) lookup(p);
  });
})();
