import { ApiError } from "#lib/api/core.js";
import { resolveApiError } from "#lib/api/errors.js";
import type {
  ImportJobDto,
  ImportPlanItemDto,
  ImportPlanListDto,
  ImportReportTileDto,
  ImportRunDto,
} from "#lib/api/generated/contracts.js";
import { IMPORTS_DEFINITION } from "#lib/constants/import-sources.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { formatNumber } from "#lib/ui/format.js";
import type { EntryStatus } from "@loomkeep/shared/enums";

// Functions read the current locale even when a plan was loaded in another one.
const LABELS = {
  READING: () => m.book_status_reading(),
  PAUSED: () => m.media_status_paused(),
  TO_READ: () => m.book_status_to_read(),
  READ: () => m.book_status_read(),
  DROPPED: () => m.library_status_dropped(),
  PLAYING: () => m.game_status_playing(),
  ONGOING: () => m.game_status_ongoing(),
  BACKLOG: () => m.game_status_backlog(),
  COMPLETED: () => m.library_status_completed(),
  LISTENED: () => m.music_status_listened(),
  TO_LISTEN: () => m.music_status_to_listen(),
  books: () => m.common_Books(),
  games: () => m.common_Games(),
  albums: () => m.common_albums(),
  podcasts: () => m.common_Podcasts(),
  series: () => m.media_series_plural(),
  movies: () => m.media_movies(),
  episodes: () => m.media_episodes(),
  playtime: () => m.game_playtime(),
  listens: () => m.import_report_listens(),
  lists: () => m.common_lists(),
  listItemsOverLimit: () => m.import_report_list_items_over_limit(),
  notFound: () => m.import_report_not_found(),
  failed: () => m.import_report_failed(),
  seriesTracked: () => m.import_group_series_tracked(),
  seriesWatchlist: () => m.import_group_series_watchlist(),
  moviesWatched: () => m.import_group_movies_watched(),
  moviesWatchlist: () => m.import_group_movies_watchlist(),
  listFilms: () => m.import_group_list_films(),
} satisfies Record<
  | NonNullable<ImportReportTileDto["id"]>
  | "seriesTracked"
  | "seriesWatchlist"
  | "moviesWatched"
  | "moviesWatchlist"
  | "listFilms"
  | "LISTENED"
  | "TO_LISTEN",
  () => string
>;

const ROW_STATUS = {
  planned: () => m.library_status_planned(),
  in_progress: () => m.library_status_in_progress(),
  completed: () => m.library_status_completed(),
  dropped: () => m.library_status_dropped(),
};

// A series with no episode to count shows the status its source states (a
// rated IMDb series is being watched), the watchlist otherwise.
const SERIES_STATUS = {
  PLANNED: () => m.library_status_planned(),
  WATCHING: () => m.library_status_in_progress(),
  REWATCHING: () => m.media_status_rewatching(),
  UP_TO_DATE: () => m.media_status_caught_up(),
  COMPLETED: () => m.library_status_completed(),
  DROPPED: () => m.library_status_dropped(),
} satisfies Record<EntryStatus, () => string>;

function label(id: string | undefined): string | null {
  return id && Object.hasOwn(LABELS, id)
    ? LABELS[id as keyof typeof LABELS]()
    : null;
}

const number = (value: number) => formatNumber(value, {}, getLocale());

export function importSourceLabel(id: string): string {
  return IMPORTS_DEFINITION[id as keyof typeof IMPORTS_DEFINITION]?.label ?? id;
}

export function importGroupLabel(id: string): string {
  return label(id) ?? m.common_other();
}

export function importReportLabel(tile: ImportReportTileDto): string {
  return label(tile.id) ?? m.common_results();
}

export function importReportSubtitle(tile: ImportReportTileDto): string | null {
  switch (tile.id) {
    case "series":
    case "movies":
      return tile.watchlistCount === undefined
        ? null
        : m.import_watchlist_count({ count: number(tile.watchlistCount) });
    case "episodes":
      return tile.value === 1
        ? m.import_viewing_created()
        : m.import_viewings_created();
    case "playtime":
      return tile.value === 1
        ? m.import_hour_imported()
        : m.import_hours_imported();
    default:
      return null;
  }
}

/** An import's figures on one line, e.g. "12 Series · 3 Movies". */
export function importRunFigures(
  run: Pick<ImportRunDto, "tiles" | "summary">,
): string | null {
  if (!run.tiles) return run.summary;
  return run.tiles
    .map((tile) => `${number(tile.value)} ${importReportLabel(tile)}`)
    .join(" · ");
}

export function importItemTitle(item: ImportPlanItemDto): string {
  return item.context?.kind === "game" && item.context.unknownTitle
    ? m.common_unknown()
    : item.sourceTitle;
}

/** The rating and the favorite mark, where a row draws them on their own. */
export function importItemMarks(item: ImportPlanItemDto): {
  rating: number | null;
  favorite: boolean;
} {
  const context = item.context;
  return {
    rating: context && "rating" in context ? context.rating : null,
    favorite: !!context && "favorite" in context && context.favorite,
  };
}

export function importItemSubtitle(
  item: ImportPlanItemDto,
  {
    marks = true,
  }: { /** With the rating and the favorite. */ marks?: boolean } = {},
): string | null {
  const context = item.context;
  // Older APIs only provide French prose: omit it instead of guessing its meaning.
  if (!context) return null;
  const parts: string[] = [];

  switch (context.kind) {
    case "game": {
      const hours = Math.round(context.playtimeMinutes / 60);
      parts.push(
        context.playtimeMinutes === 0
          ? m.game_never_played()
          : `${hours === 0 ? "< 1" : number(hours)} ${m.common_hours_short()}`,
      );
      if (context.recentlyPlayed) parts.push(m.game_played_recently());
      return parts.join(" · ");
    }

    case "series": {
      const count = number(context.episodesWatched);
      parts.push(
        context.episodesWatched === 0
          ? SERIES_STATUS[context.status ?? "PLANNED"]()
          : context.episodesWatched === 1
            ? m.import_episode_watched({ count })
            : m.import_episodes_watched({ count }),
      );

      const ratedSeasons = context.ratedSeasons ?? 0;

      if (ratedSeasons > 0) {
        const seasons = number(ratedSeasons);
        parts.push(
          ratedSeasons === 1
            ? m.import_season_rated({ count: seasons })
            : m.import_seasons_rated({ count: seasons }),
        );
      }

      const ratedEpisodes = context.ratedEpisodes ?? 0;

      if (ratedEpisodes > 0) {
        const episodes = number(ratedEpisodes);
        parts.push(
          ratedEpisodes === 1
            ? m.import_episode_rated({ count: episodes })
            : m.import_episodes_rated({ count: episodes }),
        );
      }

      break;
    }

    case "movie":
      if (context.year !== null) parts.push(String(context.year));
      if (context.rewatches > 0)
        parts.push(
          m.import_viewing_count({ count: number(context.rewatches + 1) }),
        );
      if (context.status) parts.push(SERIES_STATUS[context.status]());
      break;

    case "album":
      if (context.artist) parts.push(context.artist);

      if (context.listens > 0) {
        parts.push(
          context.listens === 1
            ? m.import_album_listen()
            : m.import_album_listens({ count: number(context.listens) }),
        );
      } else {
        parts.push(
          m.import_tracks_heard({ count: number(context.tracksHeard) }),
        );
      }

      return parts.join(" · ");

    case "podcast":
      return context.author;

    case "row":
      if (context.year !== null) parts.push(String(context.year));
      parts.push(ROW_STATUS[context.status]());
      break;
  }

  if (marks) {
    if (context.rating !== null) parts.push(`★ ${number(context.rating)}/10`);
    if ("favorite" in context && context.favorite)
      parts.push(`♥ ${m.common_favorite()}`);
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function importListSubtitle(list: ImportPlanListDto): string {
  const count = number(list.itemCount);
  return list.itemCount === 1
    ? m.import_list_title({ count })
    : m.import_list_titles({ count });
}

export function importJobError(job: Pick<ImportJobDto, "errorCode">): string {
  return job.errorCode
    ? resolveApiError(new ApiError(500, "", job.errorCode))
    : m.import_processing_failed();
}
