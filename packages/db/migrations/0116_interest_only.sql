-- Owner 25 Dec 2026, 6:09-6:12 PM IST: no bulk or general emails without real buyer or supplier interest; 100-150 emails a day
-- in all, hand-written and automatic together; every email written about that company's own published need.
-- Automatic buyer emails go only to buyers that posted a requirement (need_level 'asked'), suppliers only for a real buyer
-- request. The numbers below are settings (Admin, key interest_only); bounceStop is a share (0.03 = 3%).
INSERT INTO system_settings (key, value, updated_at) VALUES ('interest_only',
  '{"on":true,"totalDaily":150,"buyerDaily":50,"supplierDaily":25,"bounceStop":0.03,"minSample":20,"levels":["asked"]}'::jsonb, now())
ON CONFLICT (key) DO NOTHING;
