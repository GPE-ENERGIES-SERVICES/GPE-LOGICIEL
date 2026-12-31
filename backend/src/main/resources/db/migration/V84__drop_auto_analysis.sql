-- An analysis is paid: it only starts when a user asks for it, never by itself after the reading of a dossier.
-- Rollback: ALTER TABLE dossier ADD COLUMN auto_analysis BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE dossier DROP COLUMN auto_analysis;
