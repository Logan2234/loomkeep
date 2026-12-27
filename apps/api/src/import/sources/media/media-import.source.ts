import type { ImportSource } from "@loomkeep/shared/contracts";
import { LIST_LIMITS } from "@loomkeep/shared/contracts";
import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { Domain, WorkTargetType } from "@loomkeep/shared/enums";
import { Logger } from "@nestjs/common";
import { mapWithConcurrency } from "../../../common/concurrency.util";

import { MediaEntryImportWriter } from "../../../media/media-entry-import.writer";
import { MediaItemService } from "../../../media/media-item.service";
import { PrismaService } from "../../../prisma/prisma.service";
import type { ImportMatchResponseDto } from "../../dto/import-match-response.dto";
import type { ImportPlanGroupResponseDto } from "../../dto/import-plan-group-response.dto";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import type { ImportReportResponseDto } from "../../dto/import-report-response.dto";
import { ImportListWriter } from "../../import-list.writer";
import { ImportReviewWriter } from "../../import-review.writer";
import {
  type CommitDecisions,
  type ImportReq,
  indexPlanMatches,
  type ProgressReporter,
} from "../../import-source";
import { RESOLVE_CONCURRENCY } from "../../import-values.util";
import type {
  ImportList,
  ImportListFilm,
  ImportMovie,
  ImportShow,
  ParsedImport,
} from "../../media-import-model";
import {
  type CommitTally,
  MediaImportWriter,
  type ResolvedMatch,
} from "./media-import.writer";
import type { MediaImportMatchResolver } from "./media-match-resolver";

/**
 * Shared mechanics of a **media** import (TV Time, Trakt, and future sources)
 * as an {@link ImportReq}: resolve every show/movie against TMDB (writing
 * nothing) → persist the chosen titles + episode watches on commit. A
 * concrete source only supplies {@link ImportReq.id} and how its raw export
 * becomes {@link ParsedImport.shows}/`.movies` — the resolve/plan/commit flow
 * lives here so a new source never re-implements it.
 *
 * Generic over `TParsed`, the source's own parse model (always at least
 * {@link ParsedImport}) — kept on the job between analyze and a later commit.
 */
export abstract class MediaImportSource<
  TParsed extends ParsedImport,
> implements ImportReq<TParsed> {
  private readonly logger = new Logger(this.constructor.name);
  abstract readonly id: ImportSource;
  readonly searchDomain = Domain.MEDIA;
  readonly supportsOverwrite = true;
  protected readonly manualSearchMediaType?: MediaType;

  constructor(
    protected readonly prisma: PrismaService,
    protected readonly mediaItemService: MediaItemService,
    protected readonly matchResolver: MediaImportMatchResolver,
    reviewWriter: ImportReviewWriter,
    /** Only for sources that export lists (Letterboxd, IMDb). */
    private readonly listWriter?: ImportListWriter,
  ) {
    this.entryWriter = new MediaEntryImportWriter(prisma);
    this.titleWriter = new MediaImportWriter(
      prisma,
      mediaItemService,
      reviewWriter,
      this.entryWriter,
    );
  }

  /** The library module's writes: an import never writes its tables itself. */
  protected readonly entryWriter: MediaEntryImportWriter;
  private readonly titleWriter: MediaImportWriter;

  abstract parseInput(input: string): TParsed;

  /**
   * Hook for sources whose export can only be fetched over the network
   * rather than parsed synchronously in {@link parseInput}:
   * mutate `parsed.shows`/`parsed.movies` in place. No-op by default — a
   * source that already parses everything in `parseInput` (TV Time's CSVs)
   * never needs to override it. Its lookups report through `progress`
   * (`setTotal` for its own share, then a tick each).
   */
  protected async load(
    parsed: TParsed,
    progress: ProgressReporter,
  ): Promise<void> {
    void parsed; // Unused here — TV Time already parses synchronously in parseInput.
    void progress;
  }

  async buildPlan(
    userId: string,
    parsed: TParsed,
    progress: ProgressReporter,
  ): Promise<ImportPlanResponseDto> {
    // The source's own lookups tick first; the total then grows by what is
    // left to resolve here, so the bar never starts over.
    let loaded = 0;
    await this.load(parsed, {
      setTotal: (total) => progress.setTotal(total),
      tick: () => {
        loaded++;
        progress.tick();
      },
    });
    // Films reachable only through a list still need resolving, so they are
    // counted up front — the keys are derivable without any match.
    const listOnlyFilms = collectListOnlyFilms(parsed);
    const pending = [
      ...parsed.shows,
      ...parsed.movies,
      ...listOnlyFilms,
    ].filter((item) => item.match === undefined).length;
    progress.setTotal(loaded + pending);

    const seriesTracked: ImportPlanItemResponseDto[] = [];
    const seriesWatchlist: ImportPlanItemResponseDto[] = [];
    const moviesWatched: ImportPlanItemResponseDto[] = [];
    const moviesWatchlist: ImportPlanItemResponseDto[] = [];
    let unresolved = 0;
    let apiErrors = 0;

    const showResults = await mapWithConcurrency(
      parsed.shows,
      RESOLVE_CONCURRENCY,
      (show) =>
        settle(show, progress, () => this.matchResolver.resolveShow(show)),
    );

    parsed.shows.forEach((show, i) => {
      const { match, apiError } = showResults[i];
      if (!match) unresolved++;
      if (apiError) apiErrors++;
      const n = show.episodes.length;
      // A source can state a status without any episode (a rated IMDb
      // series): that is followed, not a watchlist entry.
      const onWatchlist = n === 0 && (show.status ?? "PLANNED") === "PLANNED";
      const item: ImportPlanItemResponseDto = {
        key: showKey(show),
        title: match?.title ?? show.title,
        sourceTitle: show.title,
        context: {
          kind: "series",
          episodesWatched: n,
          status: show.status ?? null,
          rating: show.rating ?? null,
          favorite: show.favorite ?? false,
          ratedSeasons: show.seasonRatings?.length ?? 0,
          ratedEpisodes:
            show.episodes.filter(
              (ep) => ep.rating !== null && ep.rating !== undefined,
            ).length + (show.episodeRatings?.length ?? 0),
        },
        coverUrl: match?.coverUrl ?? null,
        match,
        include: match !== null,
        alreadyInLibrary: false,
        defaultStatus: null,
        ...(apiError && { apiError }),
      };
      (onWatchlist ? seriesWatchlist : seriesTracked).push(item);
    });

    const movieResults = await mapWithConcurrency(
      parsed.movies,
      RESOLVE_CONCURRENCY,
      (movie) =>
        settle(movie, progress, () => this.matchResolver.resolveMovie(movie)),
    );

    parsed.movies.forEach((movie, i) => {
      const { match, apiError } = movieResults[i];
      if (!match) unresolved++;
      if (apiError) apiErrors++;
      const item: ImportPlanItemResponseDto = {
        key: movieKey(movie),
        title: match?.title ?? movie.title,
        sourceTitle: movie.title,
        context: {
          kind: "movie",
          year: movie.year,
          rewatches: movie.rewatchedAt.length,
          rating: movie.rating ?? null,
          favorite: movie.favorite ?? false,
          status: movie.status ?? null,
        },
        coverUrl: match?.coverUrl ?? null,
        match,
        include: match !== null,
        alreadyInLibrary: false,
        defaultStatus: null,
        ...(apiError && { apiError }),
      };
      (movie.watched || movie.status ? moviesWatched : moviesWatchlist).push(
        item,
      );
    });

    const listFilms: ImportPlanItemResponseDto[] = [];
    const listResults = await mapWithConcurrency(
      listOnlyFilms,
      RESOLVE_CONCURRENCY,
      (film) =>
        settle(film, progress, () =>
          film.type === "SERIES"
            ? this.matchResolver.resolveShow(asShow(film))
            : this.matchResolver.resolveMovie(asMovie(film)),
        ),
    );

    listOnlyFilms.forEach((film, i) => {
      const { match, apiError } = listResults[i];
      if (!match) unresolved++;
      if (apiError) apiErrors++;
      listFilms.push({
        key: listItemKey(film),
        title: match?.title ?? film.title,
        sourceTitle: film.title,
        context: {
          kind: "movie",
          year: film.year,
          rewatches: 0,
          rating: null,
          favorite: false,
        },
        coverUrl: match?.coverUrl ?? null,
        match,
        include: match !== null,
        alreadyInLibrary: false,
        defaultStatus: null,
        ...(apiError && { apiError }),
      });
    });

    const groups: ImportPlanGroupResponseDto[] = [
      { id: "seriesTracked", items: seriesTracked },
      { id: "seriesWatchlist", items: seriesWatchlist },
      { id: "moviesWatched", items: moviesWatched },
      { id: "moviesWatchlist", items: moviesWatchlist },
      { id: "listFilms", items: listFilms },
    ].filter((g) => g.items.length > 0);

    // Rows the source could not place anywhere have no item to review, but
    // still count as what the analysis failed to match.
    const unplaced = parsed.unplaced ?? 0;
    unresolved += unplaced;
    apiErrors += parsed.unplacedByOutage ?? 0;

    if (apiErrors > 0) {
      this.logger.warn(
        `${apiErrors} title(s) not looked up: the catalogue didn't answer`,
      );
    }

    const total =
      parsed.shows.length +
      parsed.movies.length +
      listOnlyFilms.length +
      unplaced;
    const lists =
      (await this.listWriter?.plan(
        userId,
        titledLists(parsed.lists).map(({ list, title }) => ({
          name: title,
          itemCount: list.items.length,
        })),
      )) ?? [];
    return {
      groups,
      counts: { total, matched: total - unresolved, unresolved, apiErrors },
      searchDomain: Domain.MEDIA,
      searchMediaType: this.manualSearchMediaType,
      ...(lists.length > 0 && { lists }),
    };
  }

  async commit(
    userId: string,
    parsed: TParsed,
    plan: ImportPlanResponseDto,
    decisions: CommitDecisions,
    progress: ProgressReporter,
  ): Promise<ImportReportResponseDto> {
    const matchByKey = indexPlanMatches(plan);
    const includedShows = parsed.shows.filter((s) =>
      decisions.include.has(showKey(s)),
    );
    const includedMovies = parsed.movies.filter((m) =>
      decisions.include.has(movieKey(m)),
    );
    progress.setTotal(includedShows.length + includedMovies.length);

    const tally: CommitTally = {
      showsImported: 0,
      showsWatchlist: 0,
      episodesCreated: 0,
      moviesImported: 0,
      moviesWatchlist: 0,
      listsCreated: 0,
      listItemsOverLimit: 0,
    };

    // Overwrite replaces the library title by title: a title's old entry and
    // watches go just before its new ones are written, whatever the export
    // doesn't cover only once every title is in. A failed title or a restart
    // then never costs a title that wasn't rewritten yet.
    const replaced = new Set<string>();

    const replaceTitle = async (match: ResolvedMatch): Promise<void> => {
      if (!decisions.overwrite) return;
      const media = await this.mediaItemService.upsertFromSource(
        match.source,
        match.sourceId,
        match.type,
      );
      if (replaced.has(media.id)) return;
      await this.entryWriter.removeTitle(userId, media.id);
      replaced.add(media.id);
    };

    // One title the catalogue or the database refuses is reported and
    // skipped: the rest of the export still goes in. Only when nothing at all
    // could be written is the failure taken as systemic, and the job fails.
    let written = 0;
    let failed = 0;
    let firstFailure: Error | null = null;

    const writeTitle = async (
      title: string,
      write: () => Promise<void>,
    ): Promise<void> => {
      try {
        await write();
        written++;
      } catch (error) {
        failed++;
        firstFailure ??= this.contextualize(error, title);
      }
    };

    for (const show of includedShows) {
      const match = this.resolvedMatch(showKey(show), decisions, matchByKey);

      if (match) {
        await writeTitle(show.title, async () => {
          await replaceTitle(match);
          await this.titleWriter.writeShow(userId, show, match, tally);
        });
      }

      progress.tick();
    }

    for (const movie of includedMovies) {
      const match = this.resolvedMatch(movieKey(movie), decisions, matchByKey);

      if (match) {
        await writeTitle(movie.title, async () => {
          await replaceTitle(match);
          await this.titleWriter.writeMovie(userId, movie, match, tally);
        });
      }

      progress.tick();
    }

    if (firstFailure && written === 0) throw firstFailure;

    // Nothing written (every title unresolved) replaces nothing: emptying
    // the library then would be the old failure all over again.
    if (decisions.overwrite && replaced.size > 0) {
      const kept = [...replaced];
      await this.entryWriter.removeAllExcept(userId, kept);
    }

    if (parsed.lists && parsed.lists.length > 0) {
      await this.writeLists(userId, parsed.lists, decisions, matchByKey, tally);
    }

    return {
      overwrite: decisions.overwrite,
      tiles: [
        {
          id: "series",
          watchlistCount: tally.showsWatchlist,
          value: tally.showsImported,
        },
        { id: "episodes", value: tally.episodesCreated },
        {
          id: "movies",
          watchlistCount: tally.moviesWatchlist,
          value: tally.moviesImported,
        },
        ...(tally.listsCreated > 0
          ? [{ id: "lists" as const, value: tally.listsCreated }]
          : []),
        ...(tally.listItemsOverLimit > 0
          ? [
              {
                id: "listItemsOverLimit" as const,
                value: tally.listItemsOverLimit,
              },
            ]
          : []),
        ...(failed > 0 ? [{ id: "failed" as const, value: failed }] : []),
      ],
    };
  }

  /** Logs a commit-time failure and names the title it happened on. */
  private contextualize(error: unknown, title: string): Error {
    const message = error instanceof Error ? error.message : String(error);
    this.logger.error(`Failed to import "${title}": ${message}`);
    return new Error(`"${title}": ${message}`, { cause: error });
  }

  /** The write target for a key: a manual override wins over the auto-match. */
  protected resolvedMatch(
    key: string,
    decisions: CommitDecisions,
    matchByKey: Map<string, ImportMatchResponseDto>,
  ): ResolvedMatch | null {
    const override = decisions.overrides.get(key);
    const chosen = override?.type ? override : matchByKey.get(key);
    if (!chosen?.type) return null;

    const match = {
      source: chosen.source as CatalogSource,
      sourceId: chosen.sourceId,
      type: chosen.type,
    };
    return this.acceptsMatch(match) ? match : null;
  }

  /** Sources may constrain manual overrides to a single catalogue. */
  protected acceptsMatch(_match: ResolvedMatch): boolean {
    return true;
  }

  /**
   * Recreates the source's custom lists, reusing the matches the plan already
   * settled so a list never re-resolves a film.
   */
  private async writeLists(
    userId: string,
    lists: ImportList[],
    decisions: CommitDecisions,
    matchByKey: Map<string, ImportMatchResponseDto>,
    tally: CommitTally,
  ): Promise<void> {
    if (!this.listWriter) return;

    const { created, overLimit } = await this.listWriter.write(
      userId,
      titledLists(lists).map(({ list, title }) => ({
        title,
        description:
          list.description?.trim().slice(0, LIST_LIMITS.description) || null,
        items: () => this.listItems(list, decisions, matchByKey),
      })),
    );
    tally.listsCreated += created;
    tally.listItemsOverLimit += overLimit;
  }

  private async listItems(
    list: ImportList,
    decisions: CommitDecisions,
    matchByKey: Map<string, ImportMatchResponseDto>,
  ) {
    const items: {
      targetType: typeof WorkTargetType.MEDIA;
      targetId: string;
      note: string | null;
    }[] = [];

    for (const film of list.items) {
      const key = listItemKey(film);
      if (!decisions.include.has(key)) continue;

      const match = this.resolvedMatch(key, decisions, matchByKey);
      if (!match) continue;

      try {
        const media = await this.mediaItemService.upsertFromSource(
          match.source,
          match.sourceId,
          match.type,
        );
        items.push({
          targetType: WorkTargetType.MEDIA,
          targetId: media.id,
          note: film.note?.trim().slice(0, LIST_LIMITS.itemNote) || null,
        });
      } catch (error) {
        throw this.contextualize(error, film.title);
      }
    }

    return items;
  }
}

/**
 * The item's match: settled by the source already, or resolved now (and only
 * then counted as progress — see `buildPlan`). A failed lookup is reported
 * rather than thrown: one title must not fail the whole analysis.
 */
async function settle(
  item: { match?: ImportMatchResponseDto | null; lookupFailed?: boolean },
  progress: ProgressReporter,
  resolve: () => Promise<ImportMatchResponseDto | null>,
): Promise<{ match: ImportMatchResponseDto | null; apiError: boolean }> {
  if (item.match !== undefined) {
    return { match: item.match, apiError: item.lookupFailed ?? false };
  }

  const result = await resolve().then(
    (match) => ({ match, apiError: false }),
    () => ({ match: null, apiError: true }),
  );
  progress.tick();
  return result;
}

/**
 * Stable per-item id carried through analyze → review → commit. TMDB numbers
 * films and series apart (1396 is both Mirror and Breaking Bad), so a show's
 * TMDB key must differ from {@link movieKey}'s.
 */
export function showKey(show: ImportShow): string {
  const { tvdb, tmdb, imdb, anilist } = show.externalIds;
  if (tvdb) return `tvdb:${tvdb}`;
  if (tmdb) return `tmdb-tv:${tmdb}`;
  if (imdb) return `imdb:${imdb}`;
  if (anilist) return `anilist:${anilist}`;
  return `show:${show.title.toLowerCase()}`;
}

export function movieKey(
  movie: Pick<ImportMovie, "title" | "year" | "externalIds">,
): string {
  const { tmdb, imdb } = movie.externalIds;
  if (tmdb) return `tmdb:${tmdb}`;
  if (imdb) return `imdb:${imdb}`;
  return `movie:${movie.title.toLowerCase()}:${movie.year ?? ""}`;
}

/**
 * List entries no show/movie entry already covers, deduplicated.
 *
 * A listed series is keyed like a show (see {@link listItemKey}), so a title
 * that is both tracked and listed is recognised as one item whichever it is.
 */
function collectListOnlyFilms(parsed: ParsedImport): ImportListFilm[] {
  const covered = new Set<string>([
    ...parsed.shows.map(showKey),
    ...parsed.movies.map(movieKey),
  ]);
  const films: ImportListFilm[] = [];

  for (const list of parsed.lists ?? []) {
    for (const film of list.items) {
      const key = listItemKey(film);
      if (covered.has(key)) continue;
      covered.add(key);
      films.push(film);
    }
  }

  return films;
}

/**
 * A listed series takes its show's key: a TV Time list names series by TVDB
 * id only, which `movieKey` does not read.
 */
function listItemKey(film: ImportListFilm): string {
  return film.type === "SERIES" ? showKey(asShow(film)) : movieKey(film);
}

/** The title a list is created under; empty means it is not created. */
function listTitle(list: ImportList): string {
  return list.name.trim().slice(0, LIST_LIMITS.title);
}

/** The export's lists under the title each will have, the unnamed ones left out. */
function titledLists(lists: ImportList[] = []) {
  return lists
    .map((list) => ({ list, title: listTitle(list) }))
    .filter(({ title }) => title !== "");
}

/** A list entry as the matcher's input, which reads nothing else. */
function asMovie(film: ImportListFilm): ImportMovie {
  return { ...film, watched: false, watchedAt: null, rewatchedAt: [] };
}

function asShow(film: ImportListFilm): ImportShow {
  return { title: film.title, externalIds: film.externalIds, episodes: [] };
}
