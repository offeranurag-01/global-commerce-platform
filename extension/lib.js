/* BuySense extension: pure helpers (no network, no DOM writes). Loaded before content.js and unit-tested. */
(function (g) {
  'use strict';
  var COUNTRY_BY_HOST = { 'amazon.com': 'US', 'amazon.in': 'IN', 'amazon.co.uk': 'GB', 'amazon.ca': 'CA', 'amazon.com.au': 'AU', 'walmart.com': 'US', 'bestbuy.com': 'US', 'target.com': 'US', 'ebay.com': 'US', 'flipkart.com': 'IN', 'etsy.com': 'US' };
  var STOP = { new: 1, with: 1, for: 1, and: 1, the: 1, a: 1, an: 1, of: 1, in: 1, to: 1, by: 1, pack: 1, set: 1, count: 1, pcs: 1, piece: 1, pieces: 1, edition: 1, version: 1, latest: 1, model: 1 };

  // Any other shop: guess the delivery country from the domain ending (.in, .co.uk, .com.au …); .com and others stay unknown.
  var COUNTRY_BY_TLD = [['.co.uk', 'GB'], ['.uk', 'GB'], ['.com.au', 'AU'], ['.au', 'AU'], ['.co.in', 'IN'], ['.in', 'IN'], ['.ca', 'CA'], ['.co.nz', 'NZ'], ['.nz', 'NZ'], ['.sg', 'SG'], ['.ae', 'AE'], ['.de', 'DE'], ['.fr', 'FR'], ['.it', 'IT'], ['.es', 'ES'], ['.nl', 'NL'], ['.ie', 'IE'], ['.us', 'US']];
  function countryFor(host) {
    var h = String(host || '').toLowerCase().replace(/^www\./, '');
    if (COUNTRY_BY_HOST[h]) return COUNTRY_BY_HOST[h];
    for (var i = 0; i < COUNTRY_BY_TLD.length; i++) if (h.slice(-COUNTRY_BY_TLD[i][0].length) === COUNTRY_BY_TLD[i][0]) return COUNTRY_BY_TLD[i][1];
    return null;
  }
  function knownStore(host) { return !!COUNTRY_BY_HOST[String(host || '').toLowerCase().replace(/^www\./, '')]; }
  /** Does this page look like a product page? Any site: schema.org Product data, or Open Graph product tags. */
  function looksLikeProduct(ld, meta) {
    if (ld && ld.title) return true;
    var m = meta || {};
    return m.ogType === 'product' || m.ogType === 'og:product' || !!m.priceAmount || m.itemtypeProduct === true;
  }
  /** Turn a long store title into a short search query: brand first, then up to 7 meaningful words. */
  function searchQuery(title, brand) {
    var words = String(title || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[^A-Za-z0-9.+-]+/).filter(function (w) { return w && w.length > 1 && !STOP[w.toLowerCase()]; });
    var out = []; var b = String(brand || '').trim();
    if (b && b.length <= 40) out.push(b);
    for (var i = 0; i < words.length && out.length < 8; i++) if (!b || words[i].toLowerCase() !== b.toLowerCase()) out.push(words[i]);
    return out.join(' ').slice(0, 120);
  }
  /** Parse a displayed price like "$1,299.99", "₹ 1,24,999", "£12.50", "1.299,00 €" into a number, or null. */
  function parsePrice(text) {
    var s = String(text || '').replace(/\s|\u00a0/g, ''); var m = s.match(/\d[\d.,]*/); if (!m) return null;
    var n = m[0];
    if (/,\d{2}$/.test(n) && n.indexOf('.') !== -1 && n.lastIndexOf('.') < n.lastIndexOf(',')) n = n.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+,\d{2}$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
    else n = n.replace(/,/g, '');
    var v = parseFloat(n); return isFinite(v) && v > 0 ? v : null;
  }
  function currencyFor(text, country) {
    var s = String(text || '');
    if (s.indexOf('₹') !== -1) return 'INR'; if (s.indexOf('£') !== -1) return 'GBP'; if (s.indexOf('€') !== -1) return 'EUR';
    if (/A\$|AU\$/.test(s) || country === 'AU') return 'AUD'; if (/C\$|CA\$/.test(s) || country === 'CA') return 'CAD';
    if (country === 'IN') return 'INR'; if (country === 'GB') return 'GBP';
    return 'USD';
  }
  /** First schema.org Product found in JSON-LD blocks (handles @graph and arrays). */
  function productFromJsonLd(blocks) {
    function walk(x) {
      if (!x || typeof x !== 'object') return null;
      if (Array.isArray(x)) { for (var i = 0; i < x.length; i++) { var r = walk(x[i]); if (r) return r; } return null; }
      var t = x['@type']; if (t === 'Product' || (Array.isArray(t) && t.indexOf('Product') !== -1)) return x;
      return x['@graph'] ? walk(x['@graph']) : null;
    }
    for (var i = 0; i < (blocks || []).length; i++) {
      try { var p = walk(JSON.parse(blocks[i])); if (p) {
        var o = Array.isArray(p.offers) ? p.offers[0] : p.offers; if (o && o.offers) o = Array.isArray(o.offers) ? o.offers[0] : o.offers;
        var price = o ? parseFloat(o.price != null ? o.price : o.lowPrice) : NaN;
        return { title: String(p.name || '').trim(), brand: typeof p.brand === 'string' ? p.brand : (p.brand && p.brand.name) || null,
          price: isFinite(price) && price > 0 ? price : null, currency: o && o.priceCurrency ? String(o.priceCurrency).toUpperCase() : null };
      } } catch (e) { /* not JSON */ }
    }
    return null;
  }
  /** Share of the query's words (3+ letters) found in a result title. A comparison is shown only for close matches. */
  function matchScore(query, title) {
    var words = String(query || '').toLowerCase().split(/[^a-z0-9.+-]+/).filter(function (w) { return w.length >= 3; });
    if (!words.length) return 0;
    var t = ' ' + String(title || '').toLowerCase().replace(/[^a-z0-9.+-]+/g, ' ') + ' ';
    var hit = 0; for (var i = 0; i < words.length; i++) if (t.indexOf(' ' + words[i]) !== -1) hit++;
    return hit / words.length;
  }
  g.BuySenseLib = { matchScore: matchScore, countryFor: countryFor, knownStore: knownStore, looksLikeProduct: looksLikeProduct, searchQuery: searchQuery, parsePrice: parsePrice, currencyFor: currencyFor, productFromJsonLd: productFromJsonLd };
})(typeof globalThis !== 'undefined' ? globalThis : this);
