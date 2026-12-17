-- Owner 17 Dec 2026: "WE HAVE TO MAKE IT 1 BILLION DOLLER COMPANY TILL DEC 2027 ... KEEP ALL AGENTS INFORMED".
-- Shared with every agent through team signals (A07) and the A60 report. Spend caps and owner approvals are unchanged.
INSERT INTO business_targets (key, value, unit, note) VALUES
  ('north_star_valuation_usd', 1000000000, 'usd', 'Owner goal: $1B company by 31 Dec 2027. Near-term: rectification checklist milestones and the December revenue target. Ad spend above the owner cap and legal commitments still need owner approval.')
ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, note=EXCLUDED.note;
-- Refresh team signals on the next tick so agents see the goal now, not in 6 hours.
UPDATE agent_definitions SET next_run_at = now() WHERE code = 'A07';
