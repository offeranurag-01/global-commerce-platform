-- 25 Dec 2026 (coordinator, via DIV): every email carries the one company address used on the site (apps/web/lib/business.ts).
-- The automatic buyer and supplier emails still had the short form from migrations 0045 and 0050.
UPDATE system_settings
   SET value = jsonb_set(value, '{postalAddress}', to_jsonb('Shashwatek Innovations Pvt Ltd, C-6, First Floor, Lohia Path, near Ashoka Tubewells, Gomti Nagar, Lucknow, Uttar Pradesh 226010, India'::text)),
       updated_at = now()
 WHERE key IN ('supplier_outreach', 'buyer_outreach') AND value ? 'postalAddress';
