-- Owner 23 Dec 2026 09:02 UTC: "are you working on adding sales coordinators / agents in different different countries?"
-- Local sales agents, import consultants, forwarders and trade representatives are invited to the consultant programme
-- (per-deal share agreed with the founder, no %). The free company finder can now file such companies as partners,
-- and Admin can add agents found by hand (email published on their own site) as partner leads.
ALTER TABLE company_candidates DROP CONSTRAINT IF EXISTS company_candidates_role_check;
ALTER TABLE company_candidates ADD CONSTRAINT company_candidates_role_check CHECK (role IN ('buyer','supplier','partner'));
