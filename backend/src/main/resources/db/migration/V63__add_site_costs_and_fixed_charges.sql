-- The site costs of an estimate (nacelle, travel...), typed by the estimator and spread over
-- the unit prices, and its own fixed charges, which only lower the net margin.
-- Rollback: DROP TABLE estimate_extra_cost; ALTER TABLE estimate DROP COLUMN base_ht, DROP COLUMN site_costs_ht;
CREATE TABLE estimate_extra_cost (
    estimate_id BIGINT         NOT NULL REFERENCES estimate (id) ON DELETE CASCADE,
    position    INTEGER        NOT NULL,
    kind        VARCHAR(10)    NOT NULL CHECK (kind IN ('SITE', 'FIXED')),
    code        VARCHAR(30),
    label       VARCHAR(200)   NOT NULL,
    mode        VARCHAR(10)    NOT NULL CHECK (mode IN ('AMOUNT', 'PERCENT')),
    -- An amount in euros, or a rate (0.05 for 5 %)
    amount      NUMERIC(15, 4) NOT NULL CHECK (amount >= 0),
    PRIMARY KEY (estimate_id, position)
);

-- Total of the items before the site costs, and the site costs spread over them
ALTER TABLE estimate ADD COLUMN base_ht NUMERIC(15, 2) NOT NULL DEFAULT 0;
ALTER TABLE estimate ADD COLUMN site_costs_ht NUMERIC(15, 2) NOT NULL DEFAULT 0;
UPDATE estimate SET base_ht = total_ht;
