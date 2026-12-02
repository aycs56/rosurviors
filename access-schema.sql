CREATE SCHEMA IF NOT EXISTS local_access;
CREATE TABLE IF NOT EXISTS local_access.accounts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL,
 credential text NOT NULL,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_login timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS access_name ON local_access.accounts(lower(name));
CREATE TABLE IF NOT EXISTS local_access.sessions (
 token text PRIMARY KEY,
 account bigint NOT NULL REFERENCES local_access.accounts(id) ON DELETE CASCADE,
 expires timestamptz NOT NULL DEFAULT now()+interval '12 hours'
);
CREATE INDEX IF NOT EXISTS access_session_account ON local_access.sessions(account);
