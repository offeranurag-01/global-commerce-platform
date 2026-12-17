-- BuySense divisions (owner 17 Dec 2026): Shop, Business, AI, RFQ, API. Features that need partners, contracts or billing
-- first are shown as "Early access"; this table keeps the real sign-ups so demand (not guesses) decides what is built next.
CREATE TABLE division_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  division text NOT NULL CHECK (division IN ('shop','business','ai','rfq','api')),
  feature text NOT NULL DEFAULT 'general',
  email citext NOT NULL,
  company text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (division, feature, email)
);
CREATE INDEX division_waitlist_created ON division_waitlist (division, created_at);

-- RFQ / business purchase requests reuse "Find it for me" (A40 works them hourly, A62 looks for missing products).
-- kind tells them apart; max_price is the most the buyer will pay per unit.
ALTER TABLE shopping_requests ADD COLUMN kind text NOT NULL DEFAULT 'personal' CHECK (kind IN ('personal','business'));
ALTER TABLE shopping_requests ADD COLUMN quantity int CHECK (quantity IS NULL OR quantity > 0);
ALTER TABLE shopping_requests ADD COLUMN needed_by date;
ALTER TABLE shopping_requests ADD COLUMN company text;
ALTER TABLE shopping_requests ADD COLUMN details text;
