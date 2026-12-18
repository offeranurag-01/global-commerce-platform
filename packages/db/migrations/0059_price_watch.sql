-- BuySense Price Watch (owner 18 Dec 2026): "Allow users to specify desired product, maximum price, preferred brand,
-- delivery location. Agents continuously monitor authorized sources and notify the user when matching offers become
-- available." Built on the existing double opt-in shopping requests (A40 checks hourly, one email a day at most, only new
-- matches, one-click stop). Adds the preferred brand, a longer optional run (30/60/90 days) and where the watch came from
-- (site form, browser extension or an embedded widget) so each channel can be judged on real confirmed watches.
ALTER TABLE shopping_requests ADD COLUMN brand text CHECK (brand IS NULL OR length(brand) BETWEEN 1 AND 60);
ALTER TABLE shopping_requests ADD COLUMN source text NOT NULL DEFAULT 'site' CHECK (source IN ('site','watch','extension','widget','api'));
