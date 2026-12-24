-- 24 Dec 2026 (traffic thread, for the owner's 75 campaigns): page views were counted by page and source only, so visits
-- could not be split by campaign tag. Same cookie-free counting as page_views_daily (no IP, no cookie, no identifier),
-- one row per day, utm_campaign and source. Only links that carry a utm_campaign tag are counted here.
CREATE TABLE IF NOT EXISTS page_views_campaign_daily (
  day date NOT NULL, campaign text NOT NULL, source text NOT NULL, path text NOT NULL DEFAULT '/',
  views integer NOT NULL DEFAULT 0, PRIMARY KEY (day, campaign, source, path)
);

-- Instagram captions can't hold clickable links (traffic thread, 24 Dec): the 25 Dec C48 post ends with a plain call to
-- action above its link line instead of "Post it free:". Only the Instagram copy, only while it is still waiting.
UPDATE social_posts SET content = jsonb_set(content, '{text}', to_jsonb(replace(content->>'text', 'Post it free: ', 'Tell us what you need to buy, free.' || chr(10))))
 WHERE platform='instagram' AND status='approved' AND content->>'campaign'='c48-emergency-supplier' AND content->>'text' LIKE '%Post it free: %';
