-- Owner monetization plan (17 Dec 2026), finance split with the build thread (owner item 15): the build thread tracks shop
-- revenue and margin; this view adds the division lines (commissions now; subscriptions and API tiers once a paid plan is
-- live with founder approval). One row per month, source and currency.
--
-- Rules (CLAUDE.md): pending commissions are not revenue; GMV is never revenue; synthetic rows never count.
-- An RFQ commission is EARNED only when the buyer has paid, the order was delivered and the 30-day return window has closed,
-- net of refunds. Until then it is EXPECTED (shown separately, never added to revenue).
ALTER TABLE rfq_quotes
  ADD COLUMN buyer_paid_at timestamptz,
  ADD COLUMN delivered_at timestamptz,
  ADD COLUMN refunded_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN is_synthetic boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT rfq_delivered_after_paid CHECK (delivered_at IS NULL OR buyer_paid_at IS NOT NULL);

CREATE VIEW division_revenue_monthly AS
WITH rfq AS (
  SELECT q.currency_code,
         q.commission_kind,
         q.commission_rate,
         q.commission_amount,
         greatest(0, q.commission_amount - round(q.commission_rate * q.refunded_amount, 2)) AS net_commission,
         q.delivered_at + interval '30 days' AS earned_at,
         q.decided_at,
         (q.buyer_paid_at IS NOT NULL AND q.delivered_at IS NOT NULL AND q.delivered_at + interval '30 days' <= now()) AS earned
    FROM rfq_quotes q
   WHERE q.status = 'accepted' AND q.commission_kind IS NOT NULL AND q.cancelled_at IS NULL AND NOT q.is_synthetic
)
SELECT date_trunc('month', earned_at)::date AS month, 'rfq_commission'::text AS source, currency_code,
       sum(net_commission)::numeric(14,2) AS revenue, 0::numeric(14,2) AS expected, count(*)::int AS transactions
  FROM rfq WHERE earned GROUP BY 1, 3
UNION ALL
SELECT date_trunc('month', decided_at)::date, 'rfq_commission_expected', currency_code,
       0, sum(net_commission)::numeric(14,2), count(*)::int
  FROM rfq WHERE NOT earned GROUP BY 1, 3;

COMMENT ON VIEW division_revenue_monthly IS 'Division revenue by month/source/currency. revenue = earned (counts toward targets); expected = not yet earned (never revenue). Shop revenue/margin is tracked by the build thread.';
