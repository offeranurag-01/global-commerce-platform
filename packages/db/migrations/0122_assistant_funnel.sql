-- 29 Dec 2026 (S12.7, R110): cookie-free counts for /business/assistant, real views and requests written by the assistant.
-- Same table and basis as before: day, step and country only; no text, address or identifier.
ALTER TABLE funnel_daily DROP CONSTRAINT IF EXISTS funnel_daily_step_check;
ALTER TABLE funnel_daily ADD CONSTRAINT funnel_daily_step_check CHECK (step IN ('buy_now_click','checkout_open','checkout_blocked','whatsapp_click',
  'rfq_form_start','rfq_submit_ok','rfq_submit_error','rfq_page_engaged','supplier_page_engaged','affiliate_page_engaged',
  'assist_page_engaged','assist_read'));
