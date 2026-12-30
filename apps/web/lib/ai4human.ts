/**
 * AI for Humanity (ai4human.in, a company of BuySense's founder): tools, automation areas and courses shown on
 * /developers and /developers/ai-tools (owner, 30 Dec 2026: "put some tools details so that customer can see what we
 * are providing"). Every name and line was read on ai4human.in on 30 Dec 2026. No prices: its paid orders are not open.
 */
export const AI4H = 'https://ai4human.in';
export const ai4hLink = (path: string, item: string) =>
  `${AI4H}${path}?utm_source=buysense&utm_medium=referral&utm_campaign=developers-ai-tools&utm_content=${item}`;

export type Ai4hTool = { slug: string; name: string; text: string; top?: boolean };

/** Owner 30 Dec (point D): after a tool, the BuySense step that fits it. Every target is a working BuySense page. */
export type NextStep = { label: string; href: string };
const ours = (path: string, item: string) => `${path}?utm_source=ai-tools&utm_campaign=${item}`;
export const NEXT_STEP: Record<string, NextStep> = {
  'quotation-generation': { label: 'Find buyers for your products', href: ours('/supplier', 'quotation-builder') },
  'spreadsheet-data-cleanup': { label: 'Post your purchase requirements', href: ours('/rfq/new', 'spreadsheet-cleaner') },
  'invoice-pdf-to-spreadsheet': { label: 'Compare supplier prices', href: ours('/rfq/analyse', 'invoice-extractor') },
  'document-translation-workflow': { label: 'Find international suppliers', href: ours('/business/assistant', 'document-translator') },
  'product-image-background-workflow': { label: 'List your products on BuySense', href: ours('/supplier', 'background-remover') },
  'procurement-tenders-and-suppliers': { label: 'Request supplier quotations', href: ours('/rfq/new', 'procurement-automation') },
};
/** Point B: the three main BuySense actions under the introduction. */
export const MAIN_ACTIONS: NextStep[] = [
  { label: 'Find Suppliers', href: ours('/business/assistant', 'find-suppliers') },
  { label: 'Get Quotations', href: ours('/rfq/new', 'get-quotations') },
  { label: 'Become a Supplier', href: ours('/supplier', 'become-supplier') },
];
const a = (slug: string) => `/automations/${slug}`;

/** "Try it with your own text": the five tools on its free tools page. */
export const TEXT_TOOLS: Ai4hTool[] = [
  { slug: 'quotation-generation', name: 'Quotation builder', text: 'Fill in the items and get a clear quotation.', top: true },
  { slug: 'spreadsheet-data-cleanup', name: 'Spreadsheet cleaner', text: 'Paste a table and get a clean one back.', top: true },
  { slug: 'faq-chatbot', name: 'Website chatbot', text: 'Paste your answers and ask it a question.', top: true },
  { slug: 'assessment', name: 'Business AI check', text: 'Answer six questions and see which work you can automate first. No account needed.', top: true },
  { slug: 'teacher-lesson-plan-drafting', name: 'Lesson planner', text: 'Draft a lesson that the teacher then checks.' },
];

/** PDF and document tools (21). They run on your own device. */
export const PDF_TOOLS: Ai4hTool[] = [
  { slug: 'invoice-pdf-to-spreadsheet', name: 'Invoices to a spreadsheet', text: 'Takes invoice lines and totals out of PDFs and flags totals that do not match.', top: true },
  { slug: 'table-extraction-from-pdf', name: 'Tables out of a PDF', text: 'Saves the tables of a PDF for a spreadsheet.', top: true },
  { slug: 'document-translation-workflow', name: 'Translate a document', text: 'Word, PDF, scanned and text files.', top: true },
  { slug: 'scanned-document-ocr', name: 'Read text from scans', text: 'Reads the text of scans and PDFs, in English and Hindi.', top: true },
  { slug: 'pdf-summarization-workflow', name: 'Short version of a PDF', text: 'Picks the key sentences, with their page numbers.' },
  { slug: 'pdf-form-filling-from-approved-data', name: 'Fill a PDF form from a table', text: 'One filled PDF for each row of your table.' },
  { slug: 'bulk-pdf-merge-and-packet-builder', name: 'Join PDFs into one packet', text: 'Merges files, with a cover list if you want one.' },
  { slug: 'financial-report-transcription-to-spreadsheet', name: 'Report figures to a spreadsheet', text: 'Copies the figures of a report and checks its totals.' },
  { slug: 'file-upload-to-structured-database-workflow', name: 'Many files to one table', text: 'Puts matching details from many files into one table.' },
  { slug: 'content-translation-and-localization', name: 'Translate a text', text: '17 languages; flags missing numbers or terms.' },
  { slug: 'multilingual-email-translation', name: 'Translate an email and your reply', text: 'Translates both ways.' },
  { slug: 'multilingual-product-listing-localization', name: 'Translate product listings', text: 'Translates the columns you choose.' },
  { slug: 'app-store-listing-localization', name: 'Translate an app store listing', text: 'Checks the store character limits.' },
  { slug: 'subtitle-translation-workflow', name: 'Translate subtitles', text: 'SRT and VTT files; flags lines that are too long.' },
  { slug: 'pdf-page-organizer', name: 'Arrange PDF pages', text: 'Reorders or removes pages.' },
  { slug: 'pdf-compression-preview', name: 'Make a PDF smaller', text: 'Lowers picture quality and shows both sizes.' },
  { slug: 'pdf-page-orientation-corrector', name: 'Turn PDF pages', text: 'Turns sideways or upside-down pages.' },
  { slug: 'document-metadata-scrubber', name: 'Remove hidden details', text: 'Strips hidden file details and says what it removed.' },
  { slug: 'pdf-bookmark-organizer', name: 'Add bookmarks to a PDF', text: 'Makes a clickable list of chapters.' },
  { slug: 'document-page-size-normalizer', name: 'Same page size for a PDF', text: 'One paper size for every page, without cropping.' },
  { slug: 'document-attachment-manifest', name: 'File list with fingerprints', text: 'Lists files with size, date and fingerprint.' },
];

/** Picture tools (8). They run on your own device. */
export const PICTURE_TOOLS: Ai4hTool[] = [
  { slug: 'product-image-background-workflow', name: 'Take the background out', text: 'For product pictures.', top: true },
  { slug: 'image-dimension-batch-resizer', name: 'Change picture sizes', text: '' },
  { slug: 'image-crop-and-focal-preview', name: 'Crop pictures', text: '' },
  { slug: 'image-format-converter', name: 'Convert pictures', text: '' },
  { slug: 'image-privacy-blur-editor', name: 'Hide parts of a picture', text: '' },
  { slug: 'image-color-palette-extractor', name: 'Colours of a picture', text: '' },
  { slug: 'thumbnail-safe-zone-overlay', name: 'Safe area check', text: '' },
  { slug: 'image-similarity-reviewer', name: 'Find look-alike pictures', text: '' },
];

export const toolPath = (t: Ai4hTool) => (t.slug === 'assessment' ? '/assessment' : a(t.slug));
export const TOOL_GROUPS = [
  { key: 'text', name: 'Try with your own text', note: 'Paste your own text or table.', tools: TEXT_TOOLS },
  { key: 'pdf', name: 'PDF and document tools', note: 'They run on your own device, so files stay with you.', tools: PDF_TOOLS },
  { key: 'picture', name: 'Picture tools', note: 'They run on your own device.', tools: PICTURE_TOOLS },
];
export const TOP_TOOLS = [...TEXT_TOOLS, ...PDF_TOOLS, ...PICTURE_TOOLS].filter((t) => t.top);
export const TOOL_COUNT = TEXT_TOOLS.length + PDF_TOOLS.length + PICTURE_TOOLS.length;

/** Automation areas most useful to buyers and suppliers (46 areas in all, 1,160 automations), with real examples. */
export const AUTOMATION_AREAS = [
  { slug: 'procurement-tenders-and-suppliers', name: 'Procurement, tenders and suppliers', examples: ['Supplier onboarding document collection', 'Supplier credential expiry tracker', 'RFQ drafting and distribution'] },
  { slug: 'accounting-invoicing-and-expenses', name: 'Accounting, invoicing and expenses', examples: ['Invoice creation from approved orders', 'Invoice payment reminder', 'Vendor invoice data extraction'] },
  { slug: 'sales-and-crm', name: 'Sales and CRM', examples: ['Quotation builder', 'Lead qualification questionnaire', 'Lead routing by territory'] },
  { slug: 'e-commerce-and-marketplaces', name: 'E-commerce and marketplaces', examples: ['Product listing generation', 'Bulk product attribute normalization', 'Product pricing rule monitor'] },
  { slug: 'logistics-transport-and-fleet', name: 'Logistics, transport and fleet', examples: ['Shipment status digest', 'Proof of delivery collection', 'Freight quotation comparison'] },
  { slug: 'manufacturing-and-quality', name: 'Manufacturing and quality', examples: ['Production order status digest', 'Daily output vs target report', 'Defect report classification'] },
  { slug: 'retail-and-local-services', name: 'Retail and local services', examples: ['Retail daily sales summary', 'Store inventory replenishment', 'Retail supplier delivery reminders'] },
  { slug: 'customer-support-and-customer-success', name: 'Customer support', examples: ['Email support reply drafts', 'Ticket classification and routing', 'Ticket escalation deadline monitor'] },
];

/** The 7 course groups of its 135 courses, with real course names. */
export const COURSE_GROUPS = [
  { name: 'MSMEs and industry', examples: ['AI for Manufacturing Units', 'AI for Textile Units', 'AI for Garment Manufacturers'] },
  { name: 'Shops and small business', examples: ['Dukaan AI: Kirana Stores', 'Dukaan AI: Garment and Footwear Shops', 'Dukaan AI: Mobile Shops'] },
  { name: 'Professionals', examples: ['AI Ki Pehli Class (introduction)', 'AI at Work: Hindi, no coding', 'AI for Freelancers'] },
  { name: 'Colleges', examples: ['AI for Commerce Students (BCom/MCom)', 'AI for Science Students (BSc/MSc)', 'AI for Arts Students (BA)'] },
  { name: 'Teachers and schools', examples: ['AI-Ready Primary Teacher (Classes 1-5)', 'AI for Secondary Teachers (Classes 9-10)'] },
  { name: 'Children and students', examples: ['AI Explorers (Classes 3-5)', 'AI Builders (Classes 6-8)'] },
  { name: 'Government departments', examples: ['AI for Gram Panchayats', 'AI for Urban Local Bodies', 'Government Office AI Day'] },
];
