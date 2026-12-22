-- 22 Dec 2026 (owner: every product traded worldwide; coordinator option 4 "demand first"): when a genuine buyer reply to our
-- outreach names a product, A18 runs one supplier web search for it (at most 10 a day) and emails the owner the suppliers it
-- found. Auto-replies, bounces, opt-outs and suppressed addresses never queue a search. Pending searches are reserved inside
-- the existing AI cap (ai_daily_usd is not raised): routine agents stop before the reserve, buyer-driven searches may use it.
CREATE TABLE IF NOT EXISTS reply_supplier_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outreach_log_id uuid NOT NULL UNIQUE REFERENCES outreach_log(id) ON DELETE CASCADE,
  buyer_prospect_id uuid REFERENCES buyer_prospects(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','skipped','no_product','searched','failed')),
  reason text,
  product text,
  suppliers jsonb NOT NULL DEFAULT '[]',
  cost_usd numeric(10,4) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  searched_at timestamptz
);
CREATE INDEX IF NOT EXISTS reply_supplier_searches_status ON reply_supplier_searches (status, created_at);
