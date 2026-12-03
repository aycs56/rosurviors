CREATE TABLE IF NOT EXISTS localro.experience_settings (
    singleton integer PRIMARY KEY CHECK (singleton = 1),
    version bigint NOT NULL DEFAULT 0,
    values jsonb NOT NULL,
    updated_by text,
    updated_at timestamptz
);
CREATE TABLE IF NOT EXISTS localro.experience_audit (
    id bigserial PRIMARY KEY,
    version bigint NOT NULL,
    actor_id bigint NOT NULL,
    actor_name text NOT NULL,
    before_values jsonb NOT NULL,
    after_values jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
