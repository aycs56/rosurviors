CREATE TABLE IF NOT EXISTS localro.mail_batches (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id bigint NOT NULL, sender text NOT NULL, title text NOT NULL, body text NOT NULL,
 entries jsonb NOT NULL, selected jsonb NOT NULL, attach jsonb,
 mode text NOT NULL CHECK(mode IN ('selected','everyone')), recipients jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS localro.mail_previews (
 token text PRIMARY KEY, actor_id bigint NOT NULL, payload jsonb NOT NULL,
 recipients jsonb NOT NULL, expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 sent_batch bigint REFERENCES localro.mail_batches
);
CREATE TABLE IF NOT EXISTS localro.mail_deliveries (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 batch bigint NOT NULL REFERENCES localro.mail_batches,
 account bigint NOT NULL REFERENCES localro.accounts,
 read_at timestamptz, claimed_at timestamptz, deleted_at timestamptz,
 UNIQUE(batch,account)
);
CREATE INDEX IF NOT EXISTS mail_inbox ON localro.mail_deliveries(account,id DESC) WHERE deleted_at IS NULL;
