import Link from 'next/link';
import { SITE_URL } from '@/lib/api';
import { PageHero } from '@/components/ui/PageHero';

export const metadata = {
  title: 'BuySense integrations: MCP for Claude and ChatGPT, SDK, n8n, OpenAPI',
  description: 'Use BuySense purchasing intelligence inside AI assistants, automations and your own software: MCP server, JavaScript SDK, OpenAPI file, n8n workflow templates, ERP purchase requests and free website widgets.',
  alternates: { canonical: '/developers/integrations' },
};
const Code = ({ children }: { children: string }) => <pre className="mt-2 overflow-x-auto rounded-lg bg-ink-900 p-3 text-xs text-ink-100"><code>{children}</code></pre>;

export default function Integrations() {
  const mcp = `${SITE_URL}/api/mcp`;
  return (
    <>
      <PageHero parent={{ href: '/developers', label: 'BuySense API' }} status="beta" title="BuySense inside other AI platforms and tools"
        lead="Product search with live offers, buy-now-or-wait verdicts, supplier quote comparison, RFQs and Price Watch, wherever you work. Free beta: 1,000 calls a day per key." />
      <div className="container-page max-w-4xl space-y-10 py-10 text-sm text-ink-700">
        <p>Every option needs your own free API key: <Link className="link" href="/developers/keys">create one here</Link>. Tools that post an RFQ or start a Price Watch only act after the person confirms by email; nothing is ever bought or charged.</p>

        <section><h2 className="text-lg">Claude and other MCP clients</h2>
          <p className="mt-1">BuySense is listed in the official MCP Registry as <code>online.buysense/buysense</code>. Remote server (Streamable HTTP, JSON-RPC over POST): <code>{mcp}</code> with header <code>Authorization: Bearer YOUR_KEY</code>. Tools: search_products, get_product, compare_quotes, create_rfq, create_price_watch.</p>
          <Code>{`{\n  "mcpServers": {\n    "buysense": {\n      "type": "http",\n      "url": "${mcp}",\n      "headers": { "Authorization": "Bearer YOUR_KEY" }\n    }\n  }\n}`}</Code>
          <p className="mt-2">Claude Code: <code>claude mcp add --transport http buysense {mcp} --header &quot;Authorization: Bearer YOUR_KEY&quot;</code></p></section>

        <section><h2 className="text-lg">ChatGPT</h2>
          <p className="mt-1">In ChatGPT plans that allow custom connectors (developer mode), add a connector with the MCP URL above. For a Custom GPT, import our OpenAPI file as an Action and set API key authentication with the header <code>X-API-Key</code>.</p>
          <p className="mt-1"><a className="link" href="/openapi.json">Download openapi.json</a></p></section>

        <section><h2 className="text-lg">JavaScript / TypeScript SDK</h2>
          <p className="mt-1">One file, no dependencies, runs anywhere with <code>fetch</code>. <a className="link" href="/sdk/buysense.mjs">Download buysense.mjs</a> (npm package planned).</p>
          <Code>{`import { BuySense } from './buysense.mjs';\nconst bs = new BuySense({ apiKey: process.env.BUYSENSE_API_KEY });\nconst { results } = await bs.searchProducts({ q: 'mesh office chair', country: 'US' });\nconst p = await bs.getProduct(results[0].slug);\nconsole.log(p.buyTiming.headline);`}</Code>
          <p className="mt-2">Python, with only the standard library:</p>
          <Code>{`import json, os, urllib.request\nreq = urllib.request.Request("${SITE_URL}/api/v1/products?q=office+chair&country=US", headers={"X-API-Key": os.environ["BUYSENSE_API_KEY"]})\nprint(json.load(urllib.request.urlopen(req))["results"][0])`}</Code></section>

        <section><h2 className="text-lg">n8n workflow templates</h2>
          <p className="mt-1">Import a file in n8n (Workflows → Import from file) and set the environment variable <code>BUYSENSE_API_KEY</code>.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><a className="link" href="/integrations/n8n/daily-price-check.json" download>Daily price check</a>: each morning, flag products whose price is good today.</li>
            <li><a className="link" href="/integrations/n8n/rfq-from-webhook.json" download>RFQ from a purchase request</a>: a webhook from your ERP, form or Slack posts a BuySense RFQ.</li>
            <li><a className="link" href="/integrations/n8n/compare-quotes.json" download>Compare supplier quotes</a>: send quotes, get the total-cost comparison back.</li>
          </ul></section>

        <section><h2 className="text-lg">ERP and procurement software</h2>
          <p className="mt-1">Any ERP that can call a URL (SAP, Oracle NetSuite, Odoo, Zoho, Tally via middleware) can use the purchasing API: post purchase requests to <code>POST /api/v1/rfqs</code>, check market prices before approving a PO with <code>GET /api/v1/products</code>, and compare supplier quotes with <code>POST /api/v1/quotes/compare</code>. Ready-made ERP connectors are in development; <Link className="link" href="/legal/contact">tell us which ERP you use</Link>.</p></section>

        <section><h2 className="text-lg">Websites and blogs</h2>
          <p className="mt-1">No key needed: <Link className="link" href="/widgets">free embeddable widgets</Link> for price comparison, product comparison, product picks, a budget calculator, a supplier quotation calculator and Price Watch sign-up.</p></section>
      </div>
    </>
  );
}
