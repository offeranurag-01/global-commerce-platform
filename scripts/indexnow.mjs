#!/usr/bin/env node
/**
 * IndexNow submit (S16, Bing/Yandex/Seznam/Naver discovery). Reads the live sitemap and
 * submits every URL to api.indexnow.org. The key is public by design: it is the file
 * apps/web/public/<key>.txt that proves we own the host.
 *
 *   node scripts/indexnow.mjs                 # submit all sitemap URLs
 *   node scripts/indexnow.mjs /guides/foo ... # submit specific paths
 */
const SITE = process.env.SITE_URL ?? 'https://buysense.online';
const KEY = process.env.INDEXNOW_KEY ?? '3e34b1d96e6b8359a57e4ea3c03e3c59';
const host = new URL(SITE).host;

async function sitemapUrls() {
  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

const args = process.argv.slice(2);
const urlList = args.length ? args.map((p) => new URL(p, SITE).toString()) : await sitemapUrls();
if (!urlList.length) { console.error('No URLs to submit'); process.exit(1); }
for (let i = 0; i < urlList.length; i += 10000) {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urlList.slice(i, i + 10000) }),
  });
  console.log(`IndexNow: ${res.status} ${res.statusText} for ${Math.min(10000, urlList.length - i)} URLs`);
  if (res.status >= 400) process.exitCode = 1;
}
