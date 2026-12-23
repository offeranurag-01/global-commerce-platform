-- Owner 23 Dec 04:44-04:45 UTC: record for each buyer lead what proves it needs something now, and split each day's
-- first buyer emails 50/50 between leads with proof of need and general companies (unused proof slots go to general).
-- need_level: 'asked' = the buyer itself posted a requirement now (public request or tender); 'awarded' = it just won a
-- contract and must supply it; 'general' = a company found in open registers with no stated need.
ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS need_level text NOT NULL DEFAULT 'general' CHECK (need_level IN ('asked','awarded','general'));
ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS need_product text;
ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS need_quantity text;
ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS need_source_url text;
ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS need_seen_on date;
UPDATE buyer_prospects b SET need_level='awarded', need_product=left(a.title, 200), need_source_url=a.notice_url, need_seen_on=a.awarded_on
  FROM contract_awards a WHERE a.id=b.award_id AND b.need_level='general';
CREATE INDEX IF NOT EXISTS buyer_prospects_need_level ON buyer_prospects (need_level, status);
