-- 26 Dec 2026: "Request a quote" on a company's page says the request goes to that company. Until now nothing recorded which
-- company it was, so a company that ships elsewhere or words its products differently never heard of it.
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES supplier_accounts(id) ON DELETE SET NULL;
