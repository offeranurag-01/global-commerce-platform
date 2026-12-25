'use client';
import { useEffect, useState } from 'react';
import { storedAffiliate } from './ReferralCapture';
import { withAffiliateCode, whatsappLink, WHATSAPP_BUY_TEXT, WHATSAPP_SUPPLY_TEXT } from '@gacp/core';
import { countStep, marketCountry } from '@/lib/funnel';

/**
 * "Chat on WhatsApp" (owner 23 Dec 2026): a plain wa.me link, so the visitor starts the chat and nothing is sent
 * without them. It sits in the page flow (never a floating bubble), so it can't cover anything on a phone.
 * Clicks are counted cookie-free in the shop funnel (step whatsapp_click: day and country only).
 */
export function WhatsAppButton({ kind = 'buy', text, label, className = '', creditAffiliate = false }: { kind?: 'buy' | 'supply'; text?: string; label?: string; className?: string; /** Order buttons only: adds the affiliate's code to the message (owner 24 Dec 2026). */ creditAffiliate?: boolean }) {
  const [aff, setAff] = useState<string | null>(null);
  useEffect(() => {
    if (!creditAffiliate) return;
    const read = () => setAff(storedAffiliate()); read();
    window.addEventListener('bs-aff', read); return () => window.removeEventListener('bs-aff', read);
  }, [creditAffiliate]);
  const href = whatsappLink(withAffiliateCode(text ?? (kind === 'supply' ? WHATSAPP_SUPPLY_TEXT : WHATSAPP_BUY_TEXT), aff), process.env.WHATSAPP_NUMBER || undefined);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => countStep('whatsapp_click', marketCountry())}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#1a8d4a] bg-white px-4 py-2 text-sm font-semibold text-[#136b38] hover:bg-[#effaf3] ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z"/></svg>
      {label ?? 'Chat on WhatsApp'}
    </a>
  );
}
