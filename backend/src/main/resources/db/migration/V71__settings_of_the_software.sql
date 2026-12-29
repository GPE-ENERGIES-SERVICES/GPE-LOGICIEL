-- What is set from the screens of Paramètres.
-- session_version: raised to end the open sessions of an account (password
-- changed, role changed, account disabled, other devices signed out).
-- password_changed_at: when its owner chose the password; null while it is
-- the one given by an administrator.
-- Rollback: DROP TABLE ai_setting, collect_source_off;
--   ALTER TABLE app_user DROP COLUMN session_version,
--   DROP COLUMN password_changed_at, DROP COLUMN last_login_at;
ALTER TABLE app_user
    ADD COLUMN session_version     INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN password_changed_at TIMESTAMPTZ,
    ADD COLUMN last_login_at       TIMESTAMPTZ;

-- One line. monthly_budget: null for the ceiling of the server (ANALYSIS_MONTHLY_BUDGET).
CREATE TABLE ai_setting (
    id             SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    paused         BOOLEAN       NOT NULL DEFAULT false,
    monthly_budget NUMERIC(8, 2) CHECK (monthly_budget >= 0),
    updated_at     TIMESTAMPTZ,
    updated_by     VARCHAR(100)
);
INSERT INTO ai_setting (id) VALUES (1);

-- The sources an administrator switched off; the others are collected.
CREATE TABLE collect_source_off (
    source     VARCHAR(50) PRIMARY KEY,
    changed_at TIMESTAMPTZ NOT NULL,
    changed_by VARCHAR(100)
);
