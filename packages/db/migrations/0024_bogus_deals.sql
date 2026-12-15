-- 15 Dec 2026: "−99%" deals came from feed price history in a different unit (cents vs dollars). A61 now ignores drops
-- above 80% and history in another currency; clear the ones already stored so nothing promotes them.
UPDATE products SET deal_pct = NULL WHERE deal_pct > 80;
