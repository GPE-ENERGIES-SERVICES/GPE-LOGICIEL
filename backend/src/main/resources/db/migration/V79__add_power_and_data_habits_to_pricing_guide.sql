-- What the quotes for power, lighting and data teach, added to the pricing guide under what it already says.
-- No figure here: the times are read in the library (WorkTimes).
-- Rollback: UPDATE guide_note SET text = split_part(text, E'\n\nCOURANTS FORTS ET FAIBLES\n', 1) || E'\n' WHERE code = 'PRICING';

UPDATE guide_note SET updated_at = now(), text = rtrim(text, E'\n') || E'\n\nCOURANTS FORTS ET FAIBLES\n'
|| '- Un point (prise, luminaire, bloc de secours, détecteur) se chiffre avec son câble et son tube si le DPGF ne leur donne pas de ligne : l''appareil seul ne suffit pas.' || E'\n'
|| '- Le temps d''un câble suit sa section, celui d''un chemin de câbles sa largeur et surtout la hauteur de pose : en grande hauteur, compter plus de temps et la nacelle.' || E'\n'
|| '- Tableau divisionnaire : la pose et le raccordement d''un côté, le câble d''alimentation de l''autre.' || E'\n'
|| '- Poste de travail et boîtier de sol : le temps suit le nombre de prises. Les RJ45 sont souvent chiffrées en courants faibles : ne pas les compter deux fois.' || E'\n'
|| '- Prise RJ45 : la prise, son câble, le raccordement côté baie et la recette de chaque lien.' || E'\n'
|| '- Baie informatique : la baie, les panneaux, les guides, les bandeaux, l''onduleur et les cordons ont chacun leur temps.' || E'\n'
|| '- Alimentations à ne pas oublier : ventilation, pompe à chaleur, ballon, ascenseur, portes, contrôle d''accès, baies.' || E'\n'
|| '- Pose seule : vérifier qui fournit le matériel et les consommables, et ne jamais prendre ce prix pour une fourniture et pose.' || E'\n'
WHERE code = 'PRICING' AND text NOT LIKE '%COURANTS FORTS ET FAIBLES%';
