-- Idle agents started 15 Dec 2026 (owner: "start idle agents").
-- A08: competitive position from our own permitted data (several partner offers for the same product, real price history).
ALTER TABLE products ADD COLUMN competitive_position numeric(4,3);
-- A13: image link checks (no copies stored, so no object storage needed).
ALTER TABLE product_images ADD COLUMN checked_at timestamptz, ADD COLUMN check_status text;
CREATE INDEX product_images_checked ON product_images (checked_at NULLS FIRST);
UPDATE agent_definitions SET schedule = '40 */2 * * *' WHERE code = 'A08';
UPDATE agent_definitions SET schedule = '10 * * * *' WHERE code = 'A13';
UPDATE agent_definitions SET schedule = '0 5 * * *' WHERE code = 'A16';
UPDATE agent_definitions SET schedule = '20 */3 * * *' WHERE code = 'A18';
