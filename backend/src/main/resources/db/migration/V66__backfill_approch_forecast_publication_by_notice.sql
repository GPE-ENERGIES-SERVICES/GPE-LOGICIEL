-- V65 matched nothing: a stored APProch payload is named "<code>-<version>". The forecast
-- publication comes from the latest payload attached to the project.
UPDATE tender t
SET forecast_publication = (r.payload -> 'project' ->> 'date_previsionnelle_de_publication')::date
FROM raw_notice r
WHERE t.source = 'APPROCH'
  AND t.forecast_publication IS NULL
  AND r.id = (SELECT max(n.raw_notice_id) FROM tender_notice n WHERE n.tender_id = t.id)
  AND r.payload -> 'project' ->> 'date_previsionnelle_de_publication' ~ '^\d{4}-\d{2}-\d{2}$';
