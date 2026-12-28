-- What GPE writes itself: its additions to the writing guide of a domain
-- (kept when the AI builds the guide again) and, under EQUIPMENT, the guide
-- of the equipment it usually installs, first filled from its former memoirs.
-- Rollback: DROP TABLE guide_note;

CREATE TABLE guide_note (
    code        VARCHAR(40)  PRIMARY KEY,
    text        TEXT         NOT NULL,
    updated_at  TIMESTAMPTZ  NOT NULL,
    updated_by  TEXT
);

INSERT INTO guide_note (code, text, updated_at, updated_by) VALUES ('EQUIPMENT', $guide$RÈGLES
- Le CCTP passe toujours avant ces habitudes : marque, origine, classement ou technique imposés.
- Fixation : vérifier l'Avis Technique ou l'évaluation pour le bac, l'étanchéité, la pente, la zone de vent et de neige.

FIXATION SELON LA TOITURE
- Bac acier ou panneau sandwich : Dome Solar Kogysun i+, fixé dans les pannes (le plus fréquent). Autres systèmes déjà proposés : Dome Solar Helios B2, Dome Solar S360M, Novotegra Top Fix Grands Éléments, Joris Ide Optiroof (bac Joris Ide), K2 BasicRail.
- Terrasse avec étanchéité : Soprasolar Fix Evo Tilt ou Fix Evo, plots soudés par l'étancheur, sans percement ni lest (le plus fréquent).
- Terrasse qui accepte du lest : K2 Dome 6. À écarter si la charge admissible est faible.
- Grande nef et ombrières : Adiwatt Optima ou Optima+.

MODULES
- Habitude : DMEGC, 450 à 500 Wc, N-Type bi-verre (le plus fréquent). Versions noires si l'aspect compte, versions PPE2 si une évaluation carbone est demandée.
- Autres déjà proposés : JinkoSolar Tiger Neo 450 Wc, LONGi Hi-MO X6.
- Marque ou origine française exigée : DualSun Flash.

ONDULEURS : Huawei SUN2000 dans tous les mémoires
- Environ 35 à 55 kWc : un 36 ou 40KTL-M3, ou deux petits onduleurs (15K-MB0 + 20K-MB0, 20K-MB0 + 25K-MB0, 2 × 25KTL-M5).
- Environ 65 à 70 kWc : 50KTL-M3, ou 30KTL-M3 + 36KTL-M3.
- Environ 100 kWc : 115KTL-M2.
- Environ 180 à 280 kWc : 100KTL-M2 + 50KTL-M3, 2 × 100KTL-M2 ou 5 × 50KTL-M3.
- Environ 500 kWc : 2 × 100KTL + 2 × 150KTL.
- Équivalents cités quand une autre marque est demandée : SMA Tripower, Fronius Verto.

SUPERVISION
- Huawei FusionSolar avec SmartLogger. Compteur de puissance ajouté pour le zéro injection.
- Webdyn, passerelle Modbus ou LoRaWAN quand le CCTP ou la GTB le demande.

ÉLECTRICITÉ DU PHOTOVOLTAÏQUE
- Câble DC Nexans H1Z2Z2-K 6 mm², câble AC U1000 R2V ; câble sans halogène de la classe demandée dans les établissements recevant du public.
- Connecteurs Stäubli MC4-Evo2. Chemins de câbles Niedax ou Cablofil, inox 316L en ambiance corrosive.
- Coffrets et protections Schneider Electric, 30 % de réserve.
- Bord de mer : protections intégrées aux onduleurs plutôt qu'un coffret DC, pour réduire les connecteurs.
- Onduleur dehors : abri ventilé ou casquette, sur dalle.

ÉLECTRICITÉ COURANTS FORTS ET FAIBLES (anciens mémoires de 2018 à 2021, références à actualiser)
- Tableaux : Schneider Electric ou Legrand, la marque de l'existant d'abord. Câbles Nexans.
- Appareillage : Legrand Mosaic et Plexo. Détecteurs de présence Theben. Goulottes Ensto. Chemins de câbles OBO ou Trayco.
- Éclairage : le luminaire du CCTP en base ; variantes Lited, Resistex, Sylvania. Éclairage de sécurité AEES, Vertiv ou Eaton.
- Baies et câblage informatique Excel. Vidéophonie Aiphone. Intrusion Honeywell. Vidéosurveillance Dahua ou Hikvision.
- Contrôle d'accès : Castel ou Eden Innovations. Horloges, sonneries et alerte PPMS Bodet.
- Sécurité incendie : la marque déjà en place, sinon Esser, Chubb, Neutronic ou Nugelec.
$guide$, now(), 'Anciens mémoires');
