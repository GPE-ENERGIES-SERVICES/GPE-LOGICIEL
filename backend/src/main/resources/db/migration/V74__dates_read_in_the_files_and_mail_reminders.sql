-- The dates of the documents, certifications and habilitations are read in their file.
-- dates_source: the words they were read from, null when a user typed them.
-- dates_read: its file was read; the files stored before are read once at the next start.
ALTER TABLE company_document ADD COLUMN dates_source text, ADD COLUMN dates_read boolean NOT NULL DEFAULT false;
ALTER TABLE company_certification ADD COLUMN dates_source text, ADD COLUMN dates_read boolean NOT NULL DEFAULT false;
ALTER TABLE employee_credential ADD COLUMN dates_source text, ADD COLUMN dates_read boolean NOT NULL DEFAULT false;

-- What each user wants by mail; no line, no mail.
CREATE TABLE notification_setting (
    user_id         bigint PRIMARY KEY REFERENCES app_user (id) ON DELETE CASCADE,
    -- Where the mails go; null: the address of the account
    email           varchar(255),
    -- Days before the end of a document, null: no reminder
    expiry_days     integer CHECK (expiry_days BETWEEN 1 AND 365),
    expiry_sent_on  date,
    alert_frequency varchar(10) NOT NULL DEFAULT 'NEVER' CHECK (alert_frequency IN ('NEVER', 'DAILY', 'WEEKLY')),
    -- Tenders collected before are never announced
    alerts_since    timestamptz,
    alerts_sent_on  date,
    last_sent_at    timestamptz,
    last_error      text
);

-- What was announced to a user, never announced again: a tender, or a step of the end of a document.
CREATE TABLE notification_sent (
    user_id bigint NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    item    varchar(100) NOT NULL,
    sent_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, item)
);
