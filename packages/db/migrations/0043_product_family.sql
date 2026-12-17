-- Variant grouping (owner's rectification checklist, 17 Dec 2026): partner feeds list each size as its own product
-- ("... Midi Skirt 6-7", "... Midi Skirt 8-9", "... Tee - XL"). product_family() strips a trailing size / age / colour
-- so lists show one card per product and the product page links the other options. Plain numbers stay
-- (model numbers such as "iPhone 15" are different products).
CREATE OR REPLACE FUNCTION product_family(t text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
  SELECT btrim(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(t, '')),
    -- trailing colour after a separator: "... - black", "..., navy blue"
    '(\s+[-–|/]\s*|\s*,\s*|\s*\(\s*)(black|white|grey|gray|navy|navy blue|blue|red|pink|green|beige|brown|cream|ivory|gold|silver|rose gold|purple|yellow|orange|multi|multicolou?r|khaki|tan|charcoal)\s*\)?\s*$', ''),
    -- trailing size or age: "6-7", "6-7 years", "12m", "size m", "xl", "uk 10", "one size"
    '(\s+[-–|/]?\s*|\s*,\s*|\s*\(\s*)(size\s*)?(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl|5xl|one size|(uk|us|eu)\s*\d{1,2}(\.\d)?|\d{1,2}\s*-\s*\d{1,2}(\s*(y|yrs|years|m|months))?|\d{1,2}\s*(y|yrs|years|m|mths|months))\s*\)?\s*$', ''),
    -- once more for "... - black - xl" / "... xl, black"
    '(\s+[-–|/]?\s*|\s*,\s*)(size\s*)?(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|black|white|grey|gray|navy|blue|red|pink|green|beige)\s*$', ''), ' -,/|(')
$fn$;
CREATE INDEX IF NOT EXISTS products_family_idx ON products (product_family(title)) WHERE status = 'active';
