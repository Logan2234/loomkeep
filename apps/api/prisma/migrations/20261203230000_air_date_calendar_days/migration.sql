-- Season and episode air dates are calendar days (TMDB gives no time), like
-- the release dates. The columns have no time zone, so a plain cast keeps the
-- day whatever the session's is; the times AniList left behind are dropped.
ALTER TABLE "Season" ALTER COLUMN "airDate" SET DATA TYPE DATE USING "airDate"::date;
ALTER TABLE "Episode" ALTER COLUMN "airDate" SET DATA TYPE DATE USING "airDate"::date;
