-- Owner 18 Dec 2026: suppliers may send their catalogue as PDF or old Excel (.xls), not only CSV/.xlsx.
-- Those files are not parsed automatically: they are kept here for the BuySense team to read and add the items by hand.
CREATE TABLE IF NOT EXISTS supplier_catalog_files (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id  uuid NOT NULL REFERENCES supplier_accounts(id) ON DELETE CASCADE,
  file_name    text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 200),
  content_type text NOT NULL CHECK (content_type IN ('application/pdf','application/vnd.ms-excel')),
  size_bytes   integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  bytes        bytea NOT NULL,
  status       text NOT NULL DEFAULT 'received' CHECK (status IN ('received','added','rejected')),
  status_note  text,
  decided_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_catalog_files_supplier_idx ON supplier_catalog_files (supplier_id, created_at DESC);
