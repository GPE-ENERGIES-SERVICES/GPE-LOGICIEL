-- The failures already stored showed the codes of the provider (HTTP 401...): said as the new ones.
UPDATE analysis
SET error_message = 'La clé de l''IA n''est plus acceptée par le fournisseur : un administrateur doit la remplacer'
WHERE error_kind = 'AUTHENTICATION';

UPDATE analysis
SET error_message = 'La réponse de l''IA est incomplète ou illisible'
WHERE error_kind = 'INVALID_RESPONSE';
