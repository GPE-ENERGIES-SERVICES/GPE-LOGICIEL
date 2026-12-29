-- The degrees of the orientation were kept as the slope of a roof plane (« azimut 180° (nord), inclinaison 16,3° »).
-- The planes nobody changed since are read again from the analysis they come from.
UPDATE technical_line l
SET tilt = CAST(replace((regexp_match(f.value, 'inclin[^0-9]*([0-9]+(?:[.,][0-9]+)?)\s*°', 'i'))[1], ',', '.') AS numeric),
    orientation = coalesce(l.orientation, (regexp_match(f.value, 'azimut[^(;,]*\(([^)]{1,60})\)', 'i'))[1])
FROM extracted_field f
JOIN analysis a ON a.id = f.analysis_id
JOIN dossier d ON d.id = a.dossier_id
WHERE l.kind = 'PLANE' AND l.origin = 'AI' AND d.tender_id = l.tender_id AND f.field_key = 'tech_planes'
  AND f.document_id IS NOT DISTINCT FROM l.document_id AND f.quote IS NOT DISTINCT FROM l.quote
  AND trim(split_part(f.value, ':', 1)) = l.text
  AND f.value ~* 'azimut[^,;]*°.*inclin[^0-9]*[0-9]+([.,][0-9]+)?\s*°';
