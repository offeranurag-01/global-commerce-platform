-- Internal linking (S16, A27): related products computed from the real catalogue.
CREATE TABLE product_links (
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  related_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('same_brand_category','same_category','cheaper_alternative')),
  score numeric(6,3) NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, related_id),
  CHECK (product_id <> related_id)
);
CREATE INDEX product_links_rank ON product_links (product_id, score DESC);
