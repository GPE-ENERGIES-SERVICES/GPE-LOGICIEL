-- What broke, kept until an administrator has looked at it: the same failure is counted, not repeated.
CREATE TABLE incident (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fingerprint VARCHAR(500) NOT NULL,
    area        VARCHAR(60)  NOT NULL,
    page        VARCHAR(300),
    user_name   VARCHAR(255),
    detail      TEXT         NOT NULL,
    occurrences INTEGER      NOT NULL DEFAULT 1,
    first_at    TIMESTAMPTZ  NOT NULL,
    last_at     TIMESTAMPTZ  NOT NULL,
    mailed_at   TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    resolved_by VARCHAR(255)
);

CREATE UNIQUE INDEX uk_incident_open ON incident (fingerprint) WHERE resolved_at IS NULL;
