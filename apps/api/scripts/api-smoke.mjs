#!/usr/bin/env node
// Independent smoke test of the public BuySense API and MCP server (owner item 9, D17).
// Uses only HTTP + the official MCP SDK client; no access to the database or app code.
// Usage: BUYSENSE_API_KEY=bsk_live_... node apps/api/scripts/api-smoke.mjs [apiRoot, default https://buysense.online/api]
// The key is created by the owner at /developers/keys (Claude never creates accounts or keys).
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const base = (process.argv[2] || process.env.BUYSENSE_API_ROOT || 'https://buysense.online/api').replace(/\/$/, '');
const key = process.env.BUYSENSE_API_KEY;
const q = process.env.BUYSENSE_SMOKE_QUERY || 'gift';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`); };

async function main() {
  // 1. Without a key everything must refuse.
  const anon = await fetch(`${base}/v1/products?q=lamp`);
  check('REST without key is 401', anon.status === 401, `status ${anon.status}`);
  const anonMcp = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) });
  check('MCP without key is 401', anonMcp.status === 401, `status ${anonMcp.status}`);
  if (!key) { console.log('\nBUYSENSE_API_KEY not set: authenticated checks skipped.'); return; }

  const h = { authorization: `Bearer ${key}` };
  const search = await fetch(`${base}/v1/products?q=${encodeURIComponent(q)}&limit=3`, { headers: h });
  const sj = await search.json().catch(() => ({}));
  check('REST search 200', search.status === 200, `status ${search.status}, ${sj.results?.length ?? 0} results`);
  check('Rate-limit headers present', search.headers.get('x-ratelimit-remaining') !== null, `remaining ${search.headers.get('x-ratelimit-remaining')}`);
  const slug = sj.results?.[0]?.slug;
  if (slug) {
    const p = await fetch(`${base}/v1/products/${encodeURIComponent(slug)}`, { headers: h });
    check('REST product detail 200', p.status === 200, slug);
  }
  const cmp = await fetch(`${base}/v1/quotes/compare`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ quotes: [{ supplier: 'A', unitPrice: 10, quantity: 100, shipping: 50 }, { supplier: 'B', unitPrice: 9, quantity: 100, shipping: 200 }] }) });
  const cj = await cmp.json().catch(() => ({}));
  check('REST quote compare 200', cmp.status === 200, JSON.stringify(cj).slice(0, 120));

  const client = new Client({ name: 'buysense-smoke', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: h } });
  await client.connect(transport);
  check('MCP initialize', true, `server ${client.getServerVersion()?.name}`);
  const tools = await client.listTools();
  check('MCP tools/list has 5 tools', tools.tools.length === 5, tools.tools.map((t) => t.name).join(', '));
  const r = await client.callTool({ name: 'search_products', arguments: { query: q, limit: 2 } });
  check('MCP search_products', !r.isError, String(r.content?.[0]?.text ?? '').slice(0, 100));
  await client.close();
}

main().catch((e) => check('Unexpected error', false, e.message)).finally(() => {
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
});
