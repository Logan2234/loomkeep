-- The ghost filter merged into the paused one (DORMANT): a saved view that
-- picked it would show everything instead.
UPDATE "SavedView"
SET "filters" = jsonb_set(
  "filters",
  '{statuses}',
  (
    SELECT jsonb_agg(picked."status" ORDER BY picked."position")
    FROM (
      SELECT
        CASE WHEN s.value = 'GHOST' THEN 'DORMANT' ELSE s.value END AS "status",
        MIN(s.ordinality) AS "position"
      FROM jsonb_array_elements_text("filters" -> 'statuses') WITH ORDINALITY AS s
      GROUP BY 1
    ) AS picked
  )
)
WHERE "filters" -> 'statuses' @> '["GHOST"]';
