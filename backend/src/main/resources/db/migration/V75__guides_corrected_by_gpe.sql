-- A writing guide is corrected by GPE: the AI then keeps the corrections when it reads new former memoirs.
-- Rollback: ALTER TABLE memoir_guide DROP COLUMN corrected_at, DROP COLUMN corrected_by;
ALTER TABLE memoir_guide ADD COLUMN corrected_at timestamptz, ADD COLUMN corrected_by text;
