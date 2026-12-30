-- Passwords tried for an address, whether or not it has an account: never says which ones exist.
CREATE TABLE login_attempt (
    email    text        PRIMARY KEY,
    failures integer     NOT NULL,
    last_at  timestamptz NOT NULL
);

-- What was sent by mail and is awaited back; only its hash is kept. One per account and use.
CREATE TABLE account_code (
    user_id    bigint      NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    purpose    varchar(20) NOT NULL CHECK (purpose IN ('LOGIN', 'ACTIVATION', 'RESET')),
    code_hash  text        NOT NULL,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    attempts   integer     NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, purpose)
);

-- A code by mail is asked after the password.
ALTER TABLE app_user ADD COLUMN second_factor boolean NOT NULL DEFAULT false;
