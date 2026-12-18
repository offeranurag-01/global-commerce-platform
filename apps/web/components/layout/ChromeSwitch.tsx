'use client';
import { usePathname } from 'next/navigation';

/**
 * Distraction-free checkout (owner redesign brief): on /checkout the full site chrome (navigation, categories, footer links,
 * floating AI button) is swapped for a minimal version, so nothing pulls the shopper away from paying.
 */
export function ChromeSwitch({ full, minimal, hideOn = ['/checkout'] }: { full: React.ReactNode; minimal?: React.ReactNode; hideOn?: string[] }) {
  const path = usePathname() ?? '/';
  // Embeddable widgets (owner 18 Dec 2026) render inside other websites' iframes: no site chrome at all there.
  if (path === '/embed' || path.startsWith('/embed/')) return null;
  const hidden = hideOn.some((p) => path === p || path.startsWith(`${p}/`));
  return <>{hidden ? minimal ?? null : full}</>;
}
