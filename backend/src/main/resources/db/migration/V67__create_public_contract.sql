-- Contracts signed by public buyers, read from the open data « Données essentielles de la
-- commande publique » (DECP, Licence Ouverte 2.0) for the domains of the company. Shown in
-- « Marchés attribués » beside the awards recorded on the tenders. Nothing else refers to it.
-- Rollback: DROP TABLE public_contract, company_name;
CREATE TABLE public_contract (
    id              BIGSERIAL      PRIMARY KEY,
    -- Identifier given by the buyer: unique for one buyer and one notification.
    decp_id         VARCHAR(100)   NOT NULL,
    buyer_siret     VARCHAR(20)    NOT NULL,
    buyer_name      VARCHAR(300),
    -- SIRET of the first holder, or its VAT number for a foreign company.
    winner_id       VARCHAR(30),
    winner_name     VARCHAR(300),
    object          TEXT           NOT NULL,
    cpv_code        VARCHAR(20),
    amount          NUMERIC(15, 2),
    notified_on     DATE           NOT NULL,
    department      VARCHAR(3),
    procedure       VARCHAR(200),
    offers_received INTEGER,
    activities      VARCHAR(20)[]  NOT NULL DEFAULT '{}',
    collected_at    TIMESTAMPTZ    NOT NULL,
    UNIQUE (buyer_siret, decp_id, notified_on)
);

-- Name of a company from its SIREN, asked once to the public company search API.
CREATE TABLE company_name (
    siren        CHAR(9)       PRIMARY KEY,
    name         VARCHAR(300),
    looked_up_at TIMESTAMPTZ   NOT NULL
);
