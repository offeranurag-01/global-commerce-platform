import { SITE_URL } from '@/lib/api';

/**
 * 23 Dec (Merchant Center "robots.txt Googlebot"): some supplier image hosts (Printify mockups) can't be fetched by
 * Googlebot-Image, so the feed points those items at a copy served from our own site (/feeds/img/<productId>).
 */
const PROXIED_HOSTS = ['images-api.printify.com'];
export function needsProxy(url: string): boolean {
  try { return PROXIED_HOSTS.includes(new URL(url).hostname.toLowerCase()); } catch { return false; }
}
export function feedImageUrl(id: string, url: string): string {
  return needsProxy(url) ? `${SITE_URL}/feeds/img/${encodeURIComponent(id)}` : url;
}
