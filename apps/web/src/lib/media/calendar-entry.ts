import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRegion } from "#lib/ui/format.js";
import { episodeLabel } from "#lib/work/episode-label.js";
import { workPath } from "@loomkeep/shared/rules";

// A calendar entry holds a show/movie, a game or an album; these read it whichever.

export const calendarTitle = (e: CalendarEntryDto) =>
  e.game?.title ?? e.album?.title ?? e.mediaItem?.title ?? "";

export const calendarPoster = (e: CalendarEntryDto) =>
  e.game?.coverUrl ?? e.album?.coverUrl ?? e.mediaItem?.coverUrl ?? null;

export const calendarItemId = (e: CalendarEntryDto) =>
  e.game?.id ?? e.album?.id ?? e.mediaItem?.id ?? "";

export const calendarHref = (e: CalendarEntryDto) =>
  e.game
    ? workPath({ domain: "GAMES", sourceId: e.game.sourceId })
    : e.album
      ? workPath({ domain: "MUSIC", sourceId: e.album.sourceId })
      : workPath({ domain: "MEDIA", ...e.mediaItem! });

/** A movie, a game or an album: a release the user opts into, not a show's episodes. */
export const isReleaseReminder = (e: CalendarEntryDto) =>
  !!e.game || !!e.album || e.mediaItem?.type === "MOVIE";

/**
 * The local `YYYY-MM-DD…` to read the entry's day from: a release or an
 * episode carries a date without a time, read as local midnight rather than
 * shifted from UTC.
 */
export const calendarDayIso = (e: CalendarEntryDto) =>
  `${e.airDate.slice(0, 10)}T00:00:00`;

/** "S1 E2", "Au cinéma · FR", "Sortie prévue ce mois-ci"… */
export function calendarCode(e: CalendarEntryDto): string {
  if (e.game)
    return e.releasePrecision === "MONTH"
      ? m.calendar_game_this_month()
      : m.calendar_game_release();
  if (e.album)
    return e.releasePrecision === "MONTH"
      ? `${e.album.artists.join(", ")} · ${m.calendar_game_this_month()}`
      : e.album.artists.join(", ");
  if (e.mediaItem?.type === "MOVIE")
    return `${e.releaseType === "cinema" ? m.media_release_cinema() : m.media_release_digital()} · ${e.releaseRegion}`;
  return e.seasonNumber === null || e.episodeNumber === null
    ? ""
    : episodeLabel(e.seasonNumber, e.episodeNumber);
}

/** "Saison 1, épisode 12", "Au cinéma, France": the words for it. */
export function calendarDetail(e: CalendarEntryDto): string {
  if (e.seasonNumber !== null && e.episodeNumber !== null)
    return m.calendar_season_episode({
      season: e.seasonNumber,
      episode: e.episodeNumber,
    });
  if (e.mediaItem?.type === "MOVIE" && e.releaseRegion)
    return `${e.releaseType === "cinema" ? m.media_release_cinema() : m.media_release_digital()}, ${formatRegion(e.releaseRegion)}`;
  return calendarCode(e);
}
