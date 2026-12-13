-- Authorised product feeds (S8, AC3). Only feeds the owner registered with a stated usage
-- authorisation are imported. Credentials are referenced by env-var NAME, never stored.
CREATE TABLE product_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  merchant_name text NOT NULL,
  programme_id uuid REFERENCES affiliate_programmes(id),
  supplier_id uuid REFERENCES suppliers(id),
  model text NOT NULL CHECK (model IN ('affiliate','dropship','digital','software_affiliate','print_on_demand','lead_gen')),
  format text NOT NULL CHECK (format IN ('csv','xml','json')),
  url text NOT NULL CHECK (url LIKE 'https://%'),
  auth_header_env text,                 -- name of env var holding an Authorization header value
  json_path text,
  field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  country_code char(2) NOT NULL REFERENCES countries(code),
  default_currency char(3) NOT NULL REFERENCES currencies(code),
  links_are_tracked boolean NOT NULL DEFAULT false,   -- feed URLs already carry our affiliate attribution
  usage_authorisation text NOT NULL,                  -- what permits us to use this data (programme terms, contract)
  image_usage_rights text,                            -- null = do not import images
  enabled boolean NOT NULL DEFAULT true,
  max_rows_per_run integer NOT NULL DEFAULT 2000 CHECK (max_rows_per_run BETWEEN 1 AND 100000),
  resume_offset integer NOT NULL DEFAULT 0,
  pass_started_at timestamptz,          -- start of the current full pass (offers unseen by its end go stale)
  last_run_at timestamptz,
  last_status text,
  last_batch_id uuid REFERENCES import_batches(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE import_batches ADD COLUMN feed_id uuid REFERENCES product_feeds(id);
ALTER TABLE product_feeds ADD COLUMN default_commission_rate numeric(8,5) CHECK (default_commission_rate IS NULL OR (default_commission_rate >= 0 AND default_commission_rate < 1));
