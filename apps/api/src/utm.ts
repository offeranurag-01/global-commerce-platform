/** A link tag (utm_source, utm_campaign) as stored: lowercase, short, safe characters, or null. Never anything personal. */
export const utmTag = (v?: string | null): string | null => { const t = (v ?? '').toLowerCase().trim().slice(0, 60); return /^[a-z0-9_.-]+$/.test(t) ? t : null; };
