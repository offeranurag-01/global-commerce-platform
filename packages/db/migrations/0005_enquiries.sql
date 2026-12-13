-- Customer support triage (S19, A41): category and a reply drafted only from verified policy text.
ALTER TABLE customer_enquiries ADD COLUMN category text;
ALTER TABLE customer_enquiries ADD COLUMN reply_draft text;
ALTER TABLE customer_enquiries ADD COLUMN triaged_at timestamptz;
CREATE INDEX customer_enquiries_open ON customer_enquiries (status, created_at);
