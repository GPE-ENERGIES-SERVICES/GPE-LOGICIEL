-- What the AI learned once from the library of former memoirs, so that a
-- section is written without sending the former memoirs again: a reading
-- note per former memoir, then one writing guide per domain built from them.
-- Rollback: DROP TABLE memoir_guide; ALTER TABLE memoir_library DROP COLUMN digest, DROP COLUMN digest_version;

ALTER TABLE memoir_library
    ADD COLUMN digest         TEXT,
    ADD COLUMN digest_version VARCHAR(40);

-- activity_code is that of the former memoirs read, GENERAL for those without one.
CREATE TABLE memoir_guide (
    activity_code  VARCHAR(40)  PRIMARY KEY,
    guide          TEXT         NOT NULL,
    memoir_ids     BIGINT[]     NOT NULL,
    built_at       TIMESTAMPTZ  NOT NULL,
    built_by       TEXT
);
