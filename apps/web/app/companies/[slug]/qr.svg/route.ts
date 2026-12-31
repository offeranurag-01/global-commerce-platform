import { companyUrl, getCompany, qrSvg, svgResponse } from '@/lib/company-share';

/** QR code of a live company page. ?for=catalogue tags the visit, ?download=1 saves the file. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const c = await getCompany((await params).slug); if (!c) return new Response('Not found', { status: 404 });
  const q = new URL(req.url).searchParams;
  return svgResponse(await qrSvg(companyUrl(c.slug, q.get('for') === 'catalogue' ? 'catalogue' : 'card')), q.get('download') ? `${c.slug}-qr.svg` : undefined);
}
