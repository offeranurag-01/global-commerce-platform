/**
 * Owner 30 Dec 2026: link AI for Humanity (ai4human.in, a company of BuySense's founder) from the developer programme,
 * so clients also find AI tools and courses. Every line below was read on ai4human.in on 30 Dec; no prices on our side.
 * Links carry utm tags so the click counts show in its own analytics. Its paid plans are not on sale yet (pricing page, 30 Dec).
 */
const BASE = 'https://ai4human.in';
const tag = (path: string, item: string) => `${BASE}${path}?utm_source=buysense&utm_medium=referral&utm_campaign=developers-ai-tools&utm_content=${item}`;

const LISTS = [
  { item: 'all-tools', path: '/ai-tools', name: 'All free tools', text: '5 tools to try with your own text, 21 PDF tools and 8 picture tools. PDF and picture tools run on your own device.' },
  { item: 'automations', path: '/automations', name: 'All automations', text: 'More than 1,100 ready-made automations, grouped by area of work such as sales, HR and invoicing.' },
  { item: 'courses', path: '/en/courses.html', name: 'All courses', text: '135 short online courses in 7 groups: students, teachers, colleges, industry, shops and small business, professionals and government.' },
  { item: 'learning-paths', path: '/academy/learning-paths', name: 'Learning paths', text: 'Take the courses in order, then use what you learned.' },
  { item: 'api', path: '/developers', name: 'AI for Humanity API', text: 'Run its tools and automations from your own software. Free keys; test runs are free.' },
];

const PICKS = [
  { item: 'quotation-builder', path: '/automations/quotation-generation', name: 'Quotation builder', text: 'Fill in the items and get a clear quotation.' },
  { item: 'spreadsheet-cleaner', path: '/automations/spreadsheet-data-cleanup', name: 'Spreadsheet cleaner', text: 'Paste a table and get a clean one back.' },
  { item: 'invoices-to-sheet', path: '/automations/invoice-pdf-to-spreadsheet', name: 'Invoices to a spreadsheet', text: 'Takes invoice lines and totals out of PDFs and flags totals that do not add up.' },
  { item: 'pdf-tables', path: '/automations/table-extraction-from-pdf', name: 'Tables out of a PDF', text: 'Saves the tables of a PDF for a spreadsheet.' },
  { item: 'translate-document', path: '/automations/document-translation-workflow', name: 'Translate a document', text: 'Word, PDF, scans and text files.' },
  { item: 'website-chatbot', path: '/automations/faq-chatbot', name: 'Website chatbot', text: 'Paste your answers and ask it a question.' },
  { item: 'business-ai-check', path: '/assessment', name: 'Business AI check', text: 'Find out which work you can automate first.' },
  { item: 'background-remover', path: '/automations/product-image-background-workflow', name: 'Product photo background', text: 'Takes the background out of a product picture.' },
];

export function AiToolsSection() {
  return (
    <section aria-labelledby="ai-tools">
      <p className="eyebrow">From AI for Humanity</p>
      <h2 id="ai-tools" className="section-title mt-1">AI tools and learning</h2>
      <p className="section-lead text-sm">AI for Humanity is a company of BuySense&apos;s founder. Its tools and courses help with the work around buying and selling: quotations, invoices, spreadsheets and documents. These links open ai4human.in. Its paid plans are not on sale yet, so nothing there can be charged now.</p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LISTS.map((l) => (
          <li key={l.item} className="card flex flex-col">
            <a href={tag(l.path, l.item)} target="_blank" rel="noopener" className="font-semibold text-ink-900 hover:underline">{l.name} ↗</a>
            <p className="mt-1 text-sm text-ink-600">{l.text}</p>
          </li>
        ))}
      </ul>
      <h3 className="mt-8 text-base font-semibold text-ink-900">Useful for buyers and suppliers</h3>
      <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {PICKS.map((p) => (
          <li key={p.item} className="text-sm"><a href={tag(p.path, p.item)} target="_blank" rel="noopener" className="font-medium text-teal-700 hover:underline">{p.name}</a> <span className="text-ink-600">{p.text}</span></li>
        ))}
      </ul>
    </section>
  );
}
