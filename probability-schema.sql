CREATE TABLE IF NOT EXISTS localro.probability_settings (
 singleton smallint PRIMARY KEY CHECK(singleton=1),
 version bigint NOT NULL CHECK(version>=0),
 values jsonb NOT NULL,
 updated_by text,
 updated_at timestamptz
);
CREATE TABLE IF NOT EXISTS localro.probability_audit (
 version bigint PRIMARY KEY,
 actor_id bigint NOT NULL,
 actor_name text NOT NULL,
 before_values jsonb NOT NULL,
 after_values jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE localro.runs ADD COLUMN IF NOT EXISTS probabilities jsonb;
ALTER TABLE localro.tower_runs ADD COLUMN IF NOT EXISTS probabilities jsonb;
ALTER TABLE localro.runs ADD COLUMN IF NOT EXISTS probability_group text;
CREATE TABLE IF NOT EXISTS localro.probability_groups (
 id text PRIMARY KEY, stage text NOT NULL, probabilities jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE TABLE IF NOT EXISTS localro.probability_group_members (
 group_id text NOT NULL REFERENCES localro.probability_groups(id),
 account bigint NOT NULL REFERENCES localro.accounts(id),
 character_id text NOT NULL, run_id text,
 PRIMARY KEY(group_id,account)
);
ALTER TABLE localro.probability_group_members ADD COLUMN IF NOT EXISTS revoked boolean NOT NULL DEFAULT false;
ALTER TABLE localro.runs ADD COLUMN IF NOT EXISTS reward_state jsonb NOT NULL DEFAULT '{}';
ALTER TABLE localro.probability_groups ADD COLUMN IF NOT EXISTS loot_state jsonb NOT NULL DEFAULT '{}';
