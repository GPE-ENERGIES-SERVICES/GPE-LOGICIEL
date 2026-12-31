-- Where each work of the AI was asked from and how to take it up again, so that
-- the interface follows it on every page and offers to resume it after a cut.
-- Rollback: ALTER TABLE ai_call DROP COLUMN page, DROP COLUMN request_path, DROP COLUMN resumable;
--   ALTER TABLE memoir_job DROP COLUMN section_ids;
ALTER TABLE ai_call
    -- The page of the interface, null for a call made in the background
    ADD COLUMN page         VARCHAR(200),
    ADD COLUMN request_path VARCHAR(200),
    -- The same request sent again is enough: it carried nothing else
    ADD COLUMN resumable    BOOLEAN NOT NULL DEFAULT false;

-- The sections asked for, null for every empty one.
ALTER TABLE memoir_job ADD COLUMN section_ids BIGINT[];
