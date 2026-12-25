-- 24 Dec 2026: real views of /rfq/new, /supplier and the affiliate page (a person scrolled, tapped or stayed 5 s), counted
-- beside the raw server page count. Day, step and country only; no identifier. 0095 is reserved for the affiliate programme.
ALTER TABLE funnel_daily DROP CONSTRAINT IF EXISTS funnel_daily_step_check;
ALTER TABLE funnel_daily ADD CONSTRAINT funnel_daily_step_check CHECK (step IN ('buy_now_click','checkout_open','checkout_blocked','whatsapp_click',
  'rfq_form_start','rfq_submit_ok','rfq_submit_error','rfq_page_engaged','supplier_page_engaged','affiliate_page_engaged'));
