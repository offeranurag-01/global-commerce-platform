-- 23 Dec 2026: count RFQ form starts and post results (cookie-free, day + country only) to see where buyers stop.
ALTER TABLE funnel_daily DROP CONSTRAINT IF EXISTS funnel_daily_step_check;
ALTER TABLE funnel_daily ADD CONSTRAINT funnel_daily_step_check CHECK (step IN ('buy_now_click','checkout_open','checkout_blocked','whatsapp_click','rfq_form_start','rfq_submit_ok','rfq_submit_error'));
