-- Short buyer-email campaigns (daily tactics from the $1B GMV strategy thread, owner-approved daily tactic process 17 Dec 2026).
-- A campaign changes only the subject and the opening of the first email for matching prospects, inside the same cap,
-- countries (no EU) and published-address rules. Sends are tagged so replies and RFQs can be judged per campaign.
ALTER TABLE outreach_log ADD COLUMN campaign text;
CREATE INDEX outreach_log_campaign_idx ON outreach_log (campaign) WHERE campaign IS NOT NULL;

INSERT INTO system_settings (key, value) VALUES ('buyer_campaigns', jsonb_build_array(
  jsonb_build_object('id', 'india-2027-sourcing', 'from', '2026-12-18', 'to', '2026-12-24', 'countries', jsonb_build_array('US', 'GB', 'CA'),
    'segments', jsonb_build_array('textiles and apparel brands', 'home and gift retailers', 'apparel, textile and home goods importers'),
    'subject', 'Planning 2027 sourcing? India quotes in 72 hours',
    'lead', 'If you are moving 2027 sourcing for apparel, textiles or home goods away from China, our India sourcing desk can help: send one request for quotation and we find and compare Indian manufacturers for you. We aim for 3 or more verified quotes within 72 hours, compared by landed cost (price, shipping, duties and fees), and you get first options within about 20 minutes.'),
  jsonb_build_object('id', 'packaging-january', 'from', '2026-12-18', 'to', '2026-12-24', 'countries', jsonb_build_array('US', 'GB', 'CA', 'AU', 'AE', 'SG'),
    'segments', jsonb_build_array('packaging buyers'),
    'subject', 'Renewing packaging in January? Compare 3 quotes first',
    'lead', 'If your packaging contracts renew in January, it may be worth comparing before you sign: send one request for quotation (boxes, mailers, labels, food packaging or anything you buy in volume) and we aim for 3 or more verified supplier quotes within 72 hours, compared by landed cost (price, shipping, duties and fees). First options arrive within about 20 minutes.')
)) ON CONFLICT (key) DO NOTHING;
