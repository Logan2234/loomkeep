-- Five single achievements become families of tiers. Whoever holds one keeps
-- it as the bronze tier; the sweep then grants the tiers above.
UPDATE "UserAchievement" SET "key" = "key" || '_bronze'
WHERE "key" IN ('marathon', 'night_owl', 'early_bird', 'big_screen', 'halloween');

UPDATE "AchievementRarity" SET "key" = "key" || '_bronze'
WHERE "key" IN ('marathon', 'night_owl', 'early_bird', 'big_screen', 'halloween');

-- The badges worn on a profile keep their place, hence the order.
UPDATE "User" SET "equippedBadgeKeys" = (
  SELECT array_agg(
    CASE
      WHEN worn."key" IN ('marathon', 'night_owl', 'early_bird', 'big_screen', 'halloween')
        THEN worn."key" || '_bronze'
      ELSE worn."key"
    END
    ORDER BY worn."place"
  )
  FROM unnest("equippedBadgeKeys") WITH ORDINALITY AS worn("key", "place")
)
WHERE "equippedBadgeKeys" && ARRAY['marathon', 'night_owl', 'early_bird', 'big_screen', 'halloween'];
