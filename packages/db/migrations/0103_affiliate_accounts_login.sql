-- Owner 24 Dec 2026 4:15 PM IST: "affiliate" is a choice at sign-up, and affiliates sign in to their own panel. An affiliate and
-- a site account are matched by the email address, which the account proved with an emailed code.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_registered_as_check;
ALTER TABLE users ADD CONSTRAINT users_registered_as_check CHECK (registered_as IS NULL OR registered_as IN ('customer','business','supplier','consultant','affiliate'));
