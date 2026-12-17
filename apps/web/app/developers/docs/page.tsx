import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'BuySense API and MCP server docs',
  description: 'Product search, offers, quote comparison and RFQs for apps and AI agents. REST API and MCP server, free beta.',
};

const BASE = 'https://buysense.online/api';
const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-lg bg-ink-900 p-3 text-xs text-white"><code>{children}</code></pre>;

export default function Docs() {
  return (
    <article className="mx-auto max-w-4xl space-y-6 px-4 py-8 text-sm leading-relaxed">
      <header>
        <h1 className="text-2xl">BuySense API and MCP server <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 align-middle text-xs font-semibold text-teal-800">Beta</span></h1>
        <p className="mt-2 text-ink-600">Purchasing infrastructure for apps and AI agents: search real products and offers, compare supplier quotes by total cost, and post requests for quotation.
          The beta is free: 1,000 calls a day and 60 a minute per key. Results are ranked by relevance and price, never by commission. No endpoint buys, pays or refunds anything.</p>
        <p className="mt-2"><Link href="/developers/keys" className="btn-primary">Get an API key</Link></p>
      </header>

      <section className="space-y-2"><h2 className="text-lg">Authentication</h2>
        <p>Send your key on every request. Keys start with <code>bsk_live_</code>.</p>
        <Code>{`Authorization: Bearer bsk_live_…      (or: x-api-key: bsk_live_…)`}</Code>
        <p>Responses carry <code>X-RateLimit-Limit</code> and <code>X-RateLimit-Remaining</code>. Over a limit you get HTTP 429; the daily limit resets at 00:00 UTC.</p>
      </section>

      <section className="space-y-2"><h2 className="text-lg">REST API v1</h2>
        <h3 className="font-semibold">Search products</h3>
        <Code>{`GET ${BASE}/v1/products?q=mesh+office+chair&country=US&maxPrice=200&limit=10`}</Code>
        <p>Returns each product's lowest live offer (price, shipping, currency, availability, when the price was checked, seller) and its page URL.</p>
        <h3 className="font-semibold">Product offers</h3>
        <Code>{`GET ${BASE}/v1/products/{slug}`}</Code>
        <h3 className="font-semibold">Compare supplier quotes</h3>
        <Code>{`POST ${BASE}/v1/quotes/compare
{ "quantity": 100, "neededWithinDays": 21,
  "quotes": [ { "supplier": "A", "currency": "USD", "unitPrice": 12.5, "quantity": 100, "shipping": 80, "tax": 0, "otherFees": 0, "deliveryDays": 14 },
              { "supplier": "B", "currency": "USD", "unitPrice": 11.9, "quantity": 100, "shipping": 160, "deliveryDays": 30 } ] }`}</Code>
        <p>Total = unit price × quantity + shipping + tax + fees. Quotes in a minority currency are not ranked (no currency conversion). Late delivery is flagged.</p>
        <h3 className="font-semibold">Post a request for quotation</h3>
        <Code>{`POST ${BASE}/v1/rfqs
{ "email": "buyer@company.com", "product": "Mesh office chair", "quantity": 20, "maxUnitPrice": 150, "currency": "USD",
  "neededBy": "2027-01-31", "country": "US", "company": "Company Inc", "details": "Black, adjustable arms" }`}</Code>
        <p>Only with the buyer's consent. The buyer receives an email and must confirm before verified suppliers can quote. Max 5 requests per email per day.</p>
        <h3 className="font-semibold">Your usage</h3>
        <Code>{`GET ${BASE}/v1/usage`}</Code>
      </section>

      <section className="space-y-2"><h2 className="text-lg">MCP server</h2>
        <p>Endpoint: <code>{BASE}/mcp</code> (streamable HTTP, JSON responses, protocol 2025-06-18). Use the same API key as a Bearer token.</p>
        <p>Tools: <code>search_products</code>, <code>get_product</code>, <code>compare_quotes</code> (read-only) and <code>create_rfq</code> (sends the user a confirmation email).</p>
        <p>Example for an MCP client config:</p>
        <Code>{`{ "mcpServers": { "buysense": { "type": "http", "url": "${BASE}/mcp",
      "headers": { "Authorization": "Bearer bsk_live_…" } } } }`}</Code>
        <p>Raw JSON-RPC:</p>
        <Code>{`POST ${BASE}/mcp
{ "jsonrpc": "2.0", "id": 1, "method": "tools/call",
  "params": { "name": "search_products", "arguments": { "query": "standing desk", "country": "US", "max_price": 400 } } }`}</Code>
      </section>

      <section className="space-y-2"><h2 className="text-lg">Terms of the beta</h2>
        <ul className="list-disc pl-5">
          <li>Show prices with the time they were checked and link to the BuySense product page; prices and stock change.</li>
          <li>Don't resell raw data in bulk or use the API to send unsolicited messages. Post RFQs only for users who asked you to.</li>
          <li>Usage-based pricing will be announced before any charge; the beta limits may change.</li>
        </ul>
      </section>
    </article>
  );
}
