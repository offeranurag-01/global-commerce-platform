-- 23 Dec live check: 247 contract awards collected, 0 winners became buyer leads. The free Wikidata lookup only knows large
-- companies, so small winners ended as 'no_website'. Store the winner's published address (postcode) from the award notice,
-- which the new free site check uses to confirm a company's own website, and look the earlier winners up again.
ALTER TABLE contract_awards ADD COLUMN IF NOT EXISTS winner_address text;
UPDATE contract_awards SET status='new', note=NULL, checked_at=NULL WHERE status='no_website' AND note='not found in free sources (Wikidata)';
