-- When the technical choices an estimate was priced on were last looked at: changed since, the page says so.
-- Rollback: ALTER TABLE estimate DROP COLUMN technical_seen_at;

ALTER TABLE estimate ADD COLUMN technical_seen_at timestamptz;
UPDATE estimate SET technical_seen_at = updated_at;
ALTER TABLE estimate ALTER COLUMN technical_seen_at SET NOT NULL;
