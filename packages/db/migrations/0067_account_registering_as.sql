-- Owner 21 Dec 2026: at sign-up the person chooses what they are registering as (customer, business buyer, supplier,
-- consultant). Stored on the account so the site can send them to the right next step and the owner can see the mix.
ALTER TABLE users ADD COLUMN registered_as text CHECK (registered_as IS NULL OR registered_as IN ('customer','business','supplier','consultant'));
