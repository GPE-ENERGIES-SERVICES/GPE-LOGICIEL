-- What pricing each quote of the library with the others showed, added to the pricing guide under what it already says.
-- Rollback: UPDATE guide_note SET text = split_part(text, E'\n\nPOINTS À RELIRE\n', 1) || E'\n' WHERE code = 'PRICING';

UPDATE guide_note SET updated_at = now(), text = rtrim(text, E'\n') || E'\n\nPOINTS À RELIRE\n'
|| '- Relire en priorité la structure, la mise à la terre, les câbles, les tableaux, l''accès et le levage : ce sont les lignes où un prix repris d''un autre chantier se trompe le plus.' || E'\n'
|| '- Une pièce seule (disjoncteur, parafoudre, connecteur, plot) ne se chiffre jamais comme tout le lot dont elle fait partie : regarder l''unité et la quantité.' || E'\n'
|| '- Quand seule la pose est chiffrée, le dire clairement et laisser le matériel à chiffrer.' || E'\n'
WHERE code = 'PRICING';
