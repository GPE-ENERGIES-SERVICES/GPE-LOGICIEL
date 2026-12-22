-- The APProch projects read before V64 get their forecast publication from their stored
-- payload, so those whose date passed leave « AO à venir ».
UPDATE tender t
SET forecast_publication = (r.payload -> 'project' ->> 'date_previsionnelle_de_publication')::date
FROM raw_notice r
WHERE t.source = 'APPROCH'
  AND r.source = 'APPROCH'
  AND r.external_id = t.external_id
  AND t.forecast_publication IS NULL
  AND r.payload -> 'project' ->> 'date_previsionnelle_de_publication' ~ '^\d{4}-\d{2}-\d{2}$';
