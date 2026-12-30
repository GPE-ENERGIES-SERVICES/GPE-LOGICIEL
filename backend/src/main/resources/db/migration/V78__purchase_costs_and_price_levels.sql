-- What GPE's own quotes cost it (purchase price and hours of each line), kept
-- beside the sale prices of the library; who sees them; the three price levels
-- of an estimate; the pricing guide. No price is written here: the reference
-- prices are computed from the library.
-- Rollback: ALTER TABLE price_library_import DROP COLUMN quote_number, DROP COLUMN quote_date, DROP COLUMN power_kwc;
--           ALTER TABLE price_library_item DROP COLUMN unit_cost, DROP COLUMN labor_hours, DROP COLUMN labor_cost,
--             DROP COLUMN supply_coefficient, DROP COLUMN labor_coefficient;
--           ALTER TABLE app_user DROP COLUMN sees_costs;
--           ALTER TABLE pricing_settings DROP COLUMN aggressive_rate, DROP COLUMN cautious_rate, DROP COLUMN min_margin_rate;
--           DELETE FROM guide_note WHERE code = 'PRICING'; DELETE FROM estimate_suggestion WHERE kind = 'COST';

ALTER TABLE price_library_import
    ADD COLUMN quote_number VARCHAR(30) UNIQUE,
    ADD COLUMN quote_date   DATE,
    ADD COLUMN power_kwc    NUMERIC(10, 2) CHECK (power_kwc > 0);

ALTER TABLE price_library_item
    ADD COLUMN unit_cost          NUMERIC(15, 4) CHECK (unit_cost >= 0),
    ADD COLUMN labor_hours        NUMERIC(12, 4) CHECK (labor_hours >= 0),
    ADD COLUMN labor_cost         NUMERIC(10, 2) CHECK (labor_cost >= 0),
    ADD COLUMN supply_coefficient NUMERIC(10, 5),
    ADD COLUMN labor_coefficient  NUMERIC(10, 5);

-- Everyone keeps seeing them until an administrator decides otherwise, person by person.
ALTER TABLE app_user ADD COLUMN sees_costs BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE pricing_settings
    ADD COLUMN aggressive_rate NUMERIC(5, 4) NOT NULL DEFAULT -0.10 CHECK (aggressive_rate > -1 AND aggressive_rate <= 0),
    ADD COLUMN cautious_rate   NUMERIC(5, 4) NOT NULL DEFAULT 0.08 CHECK (cautious_rate >= 0 AND cautious_rate < 1),
    ADD COLUMN min_margin_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.15 CHECK (min_margin_rate >= 0 AND min_margin_rate < 1);

INSERT INTO guide_note (code, text, updated_at, updated_by) VALUES ('PRICING', $guide$RÈGLES
- Le CCTP et le DPGF passent avant ces habitudes : lire ce que chaque ligne comprend avant de la chiffrer.
- Une ligne sans base fiable reste « à chiffrer » : demander un prix au fournisseur ou au sous-traitant.
- Une prestation demandée au CCTP mais absente du DPGF se répartit dans les lignes existantes, ou se signale à l'acheteur.
- Ne pas compter deux fois : si les connecteurs, les chemins de câbles ou la terre ont leur ligne, les retirer du câblage.

CE QUE CHAQUE PRIX COMPREND
- Modules : le module, sa pose, le calepinage et les pinces. Le câblage entre modules a souvent sa propre ligne.
- Structure : rails, fixations, accessoires et étude du fabricant. Sur terrasse, vérifier qui pose les plots : souvent l'étancheur.
- Onduleurs : l'appareil, son support, la pose, le raccordement et le paramétrage. L'extension de garantie se chiffre à part.
- Câbles DC : câble solaire, connecteurs, repérage et passage sous les modules.
- Câbles AC : de l'onduleur au tableau photovoltaïque, puis du tableau au point de livraison. La section dépend de la longueur : la vérifier.
- Tableau photovoltaïque : enveloppe, protections, parafoudres, borniers, câblage et repérage, avec la réserve demandée.
- Mise à la terre : modules, châssis, chemins de câbles, onduleurs et tableau, jusqu'à la barrette du bâtiment.
- Supervision : passerelle, compteur, câble de communication, paramétrage et abonnement sur la durée demandée.
- Études : plans et notes de calcul d'exécution. Le DOE a souvent sa propre ligne.

OUBLIS FRÉQUENTS
- Accès et sécurité : nacelle ou grue, échafaudage, garde-corps, ligne de vie.
- Consuel, bureau de contrôle et demande de raccordement au gestionnaire du réseau.
- Arrêt d'urgence : la bobine côté tableau, les câbles et la signalisation, pas seulement le bouton.
- Percements, rebouchage coupe-feu et traversées d'étanchéité.
- Abri ou casquette des onduleurs posés dehors, clôture si elle est demandée.
- Tranchées, fourreaux, chambres de tirage et détection des réseaux enterrés.
- Formation des utilisateurs, essais à la réception, levée des réserves et évacuation des déchets.
- Disjoncteur à ajouter dans le tableau existant du bâtiment.
- Modules de rechange, maintenance et garanties longues quand le CCTP les demande.

FORFAITS
- Un forfait ne se recopie jamais d'un chantier à l'autre : il se ramène à la puissance installée.
- Suivent la taille : structure, câbles, terre, tableau, accès, abris.
- Bougent peu avec la taille : Consuel, essais, DOE, supervision, signalétique, arrêt d'urgence.
- Pose seule (matériel fourni par le client) : ne compter que les heures et les petites fournitures.
$guide$, now(), 'Anciens devis');
