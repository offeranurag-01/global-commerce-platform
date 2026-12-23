-- Owner 23 Dec 2026: "Invite business to get registered with us and having a page for their business". Every verified
-- business that opts in gets a free public page (/companies/<slug>): name, what it sells and buys, country, website.
-- Never the contact name, email or phone. Off until the business ticks the box (consent); the business can switch it off.
ALTER TABLE supplier_accounts ADD COLUMN IF NOT EXISTS public_page boolean NOT NULL DEFAULT false;
ALTER TABLE supplier_accounts ADD COLUMN IF NOT EXISTS page_slug text;
ALTER TABLE supplier_accounts ADD COLUMN IF NOT EXISTS buys text[] NOT NULL DEFAULT '{}';
UPDATE supplier_accounts SET page_slug = trim(both '-' from left(regexp_replace(lower(company), '[^a-z0-9]+', '-', 'g'), 60)) || '-' || left(replace(id::text, '-', ''), 6)
 WHERE page_slug IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS supplier_accounts_page_slug ON supplier_accounts (page_slug);
-- Owner 23 Dec: "we can find buyers or sellers within 24-48 hours". Each new supplier gets one email with matching open buyer
-- requests and likely buyers from the companies we collected (free sources), or "nothing matching yet". Sent once.
ALTER TABLE supplier_accounts ADD COLUMN IF NOT EXISTS welcome_matches_at timestamptz;
UPDATE supplier_accounts SET welcome_matches_at = now() WHERE created_at < now() - interval '7 days';
