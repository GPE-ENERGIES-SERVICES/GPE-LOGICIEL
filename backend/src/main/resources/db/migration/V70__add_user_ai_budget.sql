-- What each person may spend on the AI in a month, set by an administrator
-- (null: no ceiling of his own), and whose call each line of the ledger is.
-- The ledger kept only the name, which changes: the account is kept too. No
-- foreign key: accounts are disabled, never deleted.
-- former_name: work already queued, or a session already open, still carries
-- the name from before a renaming.
-- Rollback: ALTER TABLE ai_call DROP COLUMN user_id;
--   ALTER TABLE app_user DROP COLUMN ai_monthly_budget, DROP COLUMN former_name;
ALTER TABLE app_user
    ADD COLUMN ai_monthly_budget NUMERIC(8, 2) CHECK (ai_monthly_budget >= 0),
    ADD COLUMN former_name       VARCHAR(100);

ALTER TABLE ai_call ADD COLUMN user_id BIGINT;

-- The analyses started by themselves count for who uploaded the file.
UPDATE ai_call c SET user_id = u.id
FROM app_user u
WHERE u.display_name = coalesce(c.created_by,
        (SELECT d.uploaded_by FROM analysis a JOIN dossier d ON d.id = a.dossier_id WHERE a.id = c.analysis_id))
  AND (SELECT count(*) FROM app_user same WHERE same.display_name = u.display_name) = 1;

CREATE INDEX idx_ai_call_user_created ON ai_call (user_id, created_at) WHERE user_id IS NOT NULL;
