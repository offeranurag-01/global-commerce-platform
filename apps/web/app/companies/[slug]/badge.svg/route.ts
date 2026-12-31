import { badgeSvg, getCompany, svgResponse } from '@/lib/company-share';

/** Badge for the company's own website. It is drawn from the live record, so it disappears when the page is switched off or the check is withdrawn. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const c = await getCompany((await params).slug); if (!c) return new Response('Not found', { status: 404 });
  return svgResponse(badgeSvg(c.company, c.verified_at));
}
