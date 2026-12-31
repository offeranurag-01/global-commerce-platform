'use client';
import { useEffect, useRef } from 'react';

/**
 * Wrapper for the free embeddable widgets (owner 18 Dec 2026). Inside another website's iframe it:
 *  - reports its height to the host page (widget.js resizes the iframe; message type "buysense:height"),
 *  - opens every link in a new tab, so visitors never get stuck inside the iframe,
 *  - tags links back to BuySense with utm_source=widget so the channel can be measured.
 */
export function EmbedFrame({ widget, children, note = 'real offers from partner stores, prices can change' }: { widget: string; children: React.ReactNode; note?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const send = () => { try { window.parent?.postMessage({ type: 'buysense:height', widget, height: Math.ceil(el.getBoundingClientRect().height) + 2, id: new URLSearchParams(location.search).get('wid') ?? undefined }, '*'); } catch { /* not framed */ } };
    const ro = new ResizeObserver(send); ro.observe(el); send();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a'); if (!a || !a.href) return;
      try {
        const u = new URL(a.href, location.href);
        if (u.origin === location.origin && !u.pathname.startsWith('/embed')) { u.searchParams.set('utm_source', 'widget'); u.searchParams.set('utm_medium', widget); a.href = u.toString(); }
      } catch { /* leave link as is */ }
      a.target = '_blank'; a.rel = `${a.rel} noopener`.trim();
    };
    document.addEventListener('click', onClick, true);
    return () => { ro.disconnect(); document.removeEventListener('click', onClick, true); };
  }, [widget]);
  return (
    <div ref={ref} className="bg-white p-3 text-sm">
      {children}
      <p className="mt-3 border-t border-line pt-2 text-[11px] text-ink-500">
        Free widget by <a href="/" className="font-semibold text-teal-700">BuySense</a> · {note} · <a href="/widgets" className="underline">Add to your site</a>
      </p>
    </div>
  );
}
