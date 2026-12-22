import { ErrorCode } from "@loomkeep/shared/catalog";
import type { ImportSource } from "@loomkeep/shared/contracts";
import {
  LIST_LIMITS,
  REVIEW_TEXT_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import type {
  CatalogSource,
  EntryStatus,
  MediaType,
} from "@loomkeep/shared/enums";
import { Domain, ListKind, WorkTargetType } from "@loomkeep/shared/enums";
import { Logger } from "@nestjs/common";
import type { ExternalSource as DbExternalSource } from "@prisma/client";
import { AppException } from "../../../common/app.exception";
import { mapWithConcurrency } from "../../../common/concurrency.util";
import type { ListService } from "../../../lists/list.service";
import { MediaEntryImportWriter } from "../../../media/media-entry-import.writer";
import { MediaItemService } from "../../../media/media-item.service";
import { assertMediaReleased } from "../../../media/movie-release.util";
import { PrismaService } from "../../../prisma/prisma.service";
import { ReviewService } from "../../../reviews/review.service";
import type { ImportMatchResponseDto } from "../../dto/import-match-response.dto";
import type { ImportPlanGroupResponseDto } from "../../dto/import-plan-group-response.dto";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type {
  ImportPlanListResponseDto,
  ImportPlanResponseDto,
} from "../../dto/import-plan-response.dto";
import type { ImportReportResponseDto } from "../../dto/import-report-response.dto";
import {
  entryStatusFromProgress,
  furthestStatus,
} from "../../entry-status.util";
import type {
  CommitDecisions,
  ImportReq,
  ProgressReporter,
} from "../../import-source";
import type {
  ImportList,
  ImportListFilm,
  ImportMovie,
  ImportShow,
  ParsedImport,
} from "../../media-import-model";
import type { MediaImportMatchResolver } from "./media-match-resolver";

/** No one rewatches an episode more than this; anything above is corrupt input. */
const MAX_WATCHES_PER_EPISODE = 100;

/** A catalogue match resolved to its required media type, ready to write. */
export type ResolvedMatch = {
  source: CatalogSource;
  sourceId: string;
  type: MediaType;
};

/** Season/episode listing reduced to what episode matching needs. */
interface EpisodeIndex {
  mediaItemId: string;
  /** "season|episode" → persisted episode id. */
  byKey: Map<string, string>;
  /** Total episodes outside season 0 — the denominator for completion. */
  totalRegular: number;
}

// Shows/movies are resolved against the catalogue a few at a time — fast
// enough for a typical export while staying polite to the TMDB API.
const RESOLVE_CONCURRENCY = 5;

/** Running tallies a commit turns into the report tiles. */
interface CommitTally {
  showsImported: number;
  showsWatchlist: number;
  episodesCreated: number;
  moviesImported: number;
  moviesWatchlist: number;
  listsCreated: number;
  /** Films a list left out past LIST_LIMITS.items. */
  listItemsOverLimit: number;
}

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
    protected readonly reviews: ReviewService,
    /** Only for sources that export lists (Letterboxd, IMDb). */
    protected readonly lists?: ListService,
  ) {
    this.entryWriter = new MediaEntryImportWriter(prisma);
  }

  /** The library module's writes: an import never writes its tables itself. */
  protected readonly entryWriter: MediaEntryImportWriter;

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

    const showMatches = await mapWithConcurrency(
      parsed.shows,
      RESOLVE_CONCURRENCY,
      (show) =>
        settle(show, progress, () => this.matchResolver.resolveShow(show)),
    );

    parsed.shows.forEach((show, i) => {
      const match = showMatches[i];
      if (!match) unresolved++;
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
      };
      (onWatchlist ? seriesWatchlist : seriesTracked).push(item);
    });

    const movieMatches = await mapWithConcurrency(
      parsed.movies,
      RESOLVE_CONCURRENCY,
      (movie) =>
        settle(movie, progress, () => this.matchResolver.resolveMovie(movie)),
    );

    parsed.movies.forEach((movie, i) => {
      const match = movieMatches[i];
      if (!match) unresolved++;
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
      };
      (movie.watched || movie.status ? moviesWatched : moviesWatchlist).push(
        item,
      );
    });

    const listFilms: ImportPlanItemResponseDto[] = [];
    const listMatches = await mapWithConcurrency(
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
      const match = listMatches[i];
      if (!match) unresolved++;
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
    const total =
      parsed.shows.length +
      parsed.movies.length +
      listOnlyFilms.length +
      unplaced;
    const lists = await this.plannedLists(userId, parsed.lists ?? []);
    return {
      groups,
      counts: { total, matched: total - unresolved, unresolved, apiErrors: 0 },
      searchDomain: Domain.MEDIA,
      searchMediaType: this.manualSearchMediaType,
      ...(lists.length > 0 && { lists }),
    };
  }

  /** The lists {@link writeLists} will create, which skips a title the user has. */
  private async plannedLists(
    userId: string,
    lists: ImportList[],
  ): Promise<ImportPlanListResponseDto[]> {
    if (!this.lists) return [];
    const titled = lists
      .map((list) => ({ list, title: listTitle(list) }))
      .filter(({ title }) => title !== "");
    if (titled.length === 0) return [];

    const existing = await this.prisma.list.findMany({
      where: { userId, title: { in: titled.map(({ title }) => title) } },
      select: { title: true },
    });
    const taken = new Set(existing.map(({ title }) => title));

    return titled
      .filter(({ title }) => !taken.has(title))
      .map(({ list, title }) => ({
        name: title,
        itemCount: list.items.length,
      }));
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
          await this.writeShow(userId, show, match, tally);
        });
      }

      progress.tick();
    }

    for (const movie of includedMovies) {
      const match = this.resolvedMatch(movieKey(movie), decisions, matchByKey);

      if (match) {
        await writeTitle(movie.title, async () => {
          await replaceTitle(match);
          await this.writeMovie(userId, movie, match, tally);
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
    matchByKey: Map<string, ResolvedMatch>,
  ): ResolvedMatch | null {
    const override = decisions.overrides.get(key);

    if (override && override.type) {
      const match = {
        source: override.source as CatalogSource,
        sourceId: override.sourceId,
        type: override.type,
      };
      return this.acceptsMatch(match) ? match : null;
    }

    const match = matchByKey.get(key) ?? null;
    return match && this.acceptsMatch(match) ? match : null;
  }

  /** Sources may constrain manual overrides to a single catalogue. */
  protected acceptsMatch(_match: ResolvedMatch): boolean {
    return true;
  }

  private async writeShow(
    userId: string,
    show: ImportShow,
    match: ResolvedMatch,
    tally: CommitTally,
  ): Promise<void> {
    if (show.episodes.length === 0) {
      const media = await this.mediaItemService.upsertFromSource(
        match.source,
        match.sourceId,
        match.type,
      );
      const status = await this.upsertSeriesEntry(
        userId,
        match.source,
        match.sourceId,
        match.type,
        show.status ?? "PLANNED",
        show,
      );

      if (show.watchAllAired && status === "COMPLETED") {
        await this.watchAiredEpisodes(userId, media.id);
      }

      await this.writeSeasonAndEpisodeRatings(userId, media.id, show);
      if (status === "PLANNED") tally.showsWatchlist++;
      else tally.showsImported++;
      return;
    }

    const index = await this.persistSeriesIndex(
      match.source,
      match.sourceId,
      match.type,
    );

    const watches: {
      episodeId: string;
      count: number;
      watchedAt: Date | null;
    }[] = [];
    const ratings: { episodeId: string; rating: number }[] = [];

    for (const ep of show.episodes) {
      const episodeId = index.byKey.get(`${ep.season}|${ep.episode}`);
      if (episodeId === undefined) continue; // numbering gap — no target
      // One row per watch: an export claiming millions (a corrupt or forged
      // TV Time `cpt`) would otherwise be allocated in full and take the API down.
      watches.push({
        episodeId,
        count: Math.min(ep.totalWatches, MAX_WATCHES_PER_EPISODE),
        watchedAt: ep.watchedAt,
      });

      if (ep.rating !== null && ep.rating !== undefined) {
        ratings.push({ episodeId, rating: ep.rating });
      }
    }

    tally.episodesCreated += await this.entryWriter.addSeriesWatches(
      userId,
      watches,
    );
    await this.writeEpisodeRatings(userId, ratings);

    // Progress counts every watch the user has, not only this run's: a
    // source rating a few episodes of a series already finished here must
    // not make it "watching" again.
    const watchedRegular = await this.prisma.episodeWatch.findMany({
      where: {
        userId,
        episode: {
          season: { mediaItemId: index.mediaItemId, number: { gt: 0 } },
        },
      },
      distinct: ["episodeId"],
      select: { episodeId: true },
    });
    const status = await this.upsertSeriesEntry(
      userId,
      match.source,
      match.sourceId,
      match.type,
      show.status ??
        entryStatusFromProgress(watchedRegular.length, index.totalRegular),
      show,
    );
    await this.writeSeasonAndEpisodeRatings(userId, index.mediaItemId, show);
    if (status === "PLANNED") tally.showsWatchlist++;
    else tally.showsImported++;
  }

  /** One undated watch of every aired episode outside the specials. */
  private async watchAiredEpisodes(
    userId: string,
    mediaItemId: string,
  ): Promise<void> {
    const aired = await this.prisma.episode.findMany({
      where: {
        season: { mediaItemId, number: { gt: 0 } },
        // As a bulk "completed": an undated episode counts as aired.
        OR: [{ airDate: null }, { airDate: { lte: new Date() } }],
      },
      select: { id: true },
    });
    await this.entryWriter.watchEpisodesOnce(
      userId,
      aired.map((episode) => episode.id),
    );
  }

  /**
   * Ratings that ride on no watch: a season's, and an episode's the user
   * rated without watching. Each lands on the catalogue's season or episode
   * of that number, if it has one.
   */
  private async writeSeasonAndEpisodeRatings(
    userId: string,
    mediaItemId: string,
    show: ImportShow,
  ): Promise<void> {
    if (!show.seasonRatings?.length && !show.episodeRatings?.length) return;

    const seasons = await this.prisma.season.findMany({
      where: { mediaItemId },
      select: {
        id: true,
        number: true,
        episodes: { select: { id: true, number: true } },
      },
    });

    for (const { season, rating } of show.seasonRatings ?? []) {
      const target = seasons.find((s) => s.number === season);
      if (!target) continue;
      await this.writeRating(userId, WorkTargetType.SEASON, target.id, rating);
    }

    for (const { season, episode, rating } of show.episodeRatings ?? []) {
      const target = seasons
        .find((s) => s.number === season)
        ?.episodes.find((e) => e.number === episode);
      if (!target) continue;
      await this.writeRating(userId, WorkTargetType.EPISODE, target.id, rating);
    }
  }

  private async writeMovie(
    userId: string,
    movie: ImportMovie,
    match: ResolvedMatch,
    tally: CommitTally,
  ): Promise<void> {
    const media = await this.mediaItemService.upsertFromSource(
      match.source,
      match.sourceId,
      match.type,
    );
    // A film TMDB still lists as upcoming (seen at a festival, say) cannot be
    // completed here yet: it is followed instead, without dates or rating.
    const watched = movie.watched && (await this.isReleased(media.id));
    // A movie is a single sitting — start and finish share the same instant.
    const watchedAt = watched ? movie.watchedAt : null;
    const existing = await this.entryWriter.findForMerge(userId, media.id);
    const status = furthestStatus(
      existing?.status ?? null,
      movie.status ?? (watched ? "COMPLETED" : "PLANNED"),
    );
    // Only ever turns favorite ON — an importer never has grounds to unset
    // something the user set manually in the app.
    const favorite = movie.favorite === true;
    const entry = await this.entryWriter.mergeMovie(
      userId,
      media.id,
      existing,
      {
        status,
        watchedAt,
        favorite,
        notes: movie.notes,
        addedAt: movie.addedAt,
      },
    );

    if (watched && movie.rewatchedAt.length > 0) {
      await this.recordMovieReplays(entry.id, movie.rewatchedAt);
    }

    // Kept on a film still to watch too: a source can rate without a watch
    // (Trakt). An upcoming film refuses it, and writeRating skips it then.
    await this.writeRating(
      userId,
      WorkTargetType.MEDIA,
      media.id,
      movie.rating,
      movie.review,
    );

    if (status === "PLANNED") tally.moviesWatchlist++;
    else tally.moviesImported++;
  }

  /**
   * Writes the source's rating, carrying its review body when there is one.
   *
   * A review needs a rating to exist at all (`Review.rating` is mandatory), so
   * text without stars — possible on Letterboxd — is dropped rather than
   * invented as a 0. Visibility is left to `upsert`, which applies the user's
   * own default: an import must not decide who sees their writing. A rating
   * or review the user already has here is theirs: the import leaves it.
   *
   * A title that is not out yet refuses a rating; the import skips it rather
   * than failing on one row.
   */
  private async writeRating(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    rating: number | null | undefined,
    review?: string | null,
  ): Promise<void> {
    if (rating === null || rating === undefined) return;

    try {
      if (await this.hasRating(userId, targetType, targetId)) return;

      if (review) {
        await this.reviews.upsert(
          userId,
          targetType,
          targetId,
          { rating, text: review.slice(0, REVIEW_TEXT_MAX_LENGTH) },
          { imported: true },
        );
        return;
      }

      await this.reviews.setRating(userId, targetType, targetId, rating, {
        imported: true,
      });
    } catch (error) {
      if (!isUnreleased(error)) throw error;
    }
  }

  /**
   * A rated episode keeps its own rating, apart from the show's
   * (WorkTargetType.EPISODE). The ones already rated here are read at once,
   * not one lookup per episode.
   */
  private async writeEpisodeRatings(
    userId: string,
    ratings: { episodeId: string; rating: number }[],
  ): Promise<void> {
    if (ratings.length === 0) return;

    const rated = new Set(
      (
        await this.prisma.review.findMany({
          where: {
            userId,
            targetType: WorkTargetType.EPISODE,
            targetId: { in: ratings.map((r) => r.episodeId) },
          },
          select: { targetId: true },
        })
      ).map((review) => review.targetId),
    );

    for (const { episodeId, rating } of ratings) {
      if (rated.has(episodeId)) continue;
      rated.add(episodeId);

      try {
        await this.reviews.setRating(
          userId,
          WorkTargetType.EPISODE,
          episodeId,
          rating,
          { imported: true },
        );
      } catch (error) {
        if (!isUnreleased(error)) throw error;
      }
    }
  }

  /** A review row always carries a rating (`Review.rating` is mandatory). */
  private async hasRating(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<boolean> {
    const existing = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { id: true },
    });
    return existing !== null;
  }

  /** Whether the title is out, by the same rule the library enforces. */
  private async isReleased(mediaItemId: string): Promise<boolean> {
    try {
      await assertMediaReleased(this.prisma, mediaItemId);
      return true;
    } catch (error) {
      if (isUnreleased(error)) return false;
      throw error;
    }
  }

  /**
   * Recreates the source's custom lists, reusing the matches the plan already
   * settled so a list never re-resolves a film.
   *
   * A list whose title the user already has is skipped rather than merged: a
   * re-run must not append the same films twice, and quietly editing a list
   * they have since curated would be worse than doing nothing.
   *
   * Created through {@link ListService}, so it gets the user's default
   * visibility (and a Figurant's forced privacy) like any list they make.
   */
  private async writeLists(
    userId: string,
    lists: ImportList[],
    decisions: CommitDecisions,
    matchByKey: Map<string, ResolvedMatch>,
    tally: CommitTally,
  ): Promise<void> {
    if (!this.lists) return;

    for (const list of lists) {
      const title = listTitle(list);
      if (!title) continue;
      const existing = await this.prisma.list.findFirst({
        where: { userId, title },
        select: { id: true },
      });
      if (existing) continue;

      const items: { targetId: string; note: string | null }[] = [];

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
          if (items.some((item) => item.targetId === media.id)) continue;
          items.push({
            targetId: media.id,
            note: film.note?.trim().slice(0, LIST_LIMITS.itemNote) || null,
          });
        } catch (error) {
          throw this.contextualize(error, film.title);
        }
      }

      if (items.length === 0) continue;

      const created = await this.lists.create(userId, {
        title,
        description:
          list.description?.trim().slice(0, LIST_LIMITS.description) || null,
        kind: ListKind.COLLECTION,
      });
      tally.listItemsOverLimit += await this.lists.addImportedItems(
        userId,
        created.id,
        items.map((item) => ({ ...item, targetType: WorkTargetType.MEDIA })),
      );
      tally.listsCreated++;
    }
  }

  private async recordMovieReplays(
    mediaEntryId: string,
    dates: Date[],
  ): Promise<void> {
    await this.entryWriter.addMovieReplays(mediaEntryId, dates);
  }

  /** Persist the series (on-demand cache) and index its stored episodes. */
  private async persistSeriesIndex(
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
  ): Promise<EpisodeIndex> {
    const media = await this.mediaItemService.upsertFromSource(
      source,
      sourceId,
      type,
    );
    const seasons = await this.prisma.season.findMany({
      where: { mediaItemId: media.id },
      include: { episodes: { select: { id: true, number: true } } },
    });

    const byKey = new Map<string, string>();
    let totalRegular = 0;

    for (const season of seasons) {
      for (const episode of season.episodes) {
        byKey.set(`${season.number}|${episode.number}`, episode.id);
        if (season.number > 0) totalRegular++;
      }
    }

    return { mediaItemId: media.id, byKey, totalRegular };
  }

  private async upsertSeriesEntry(
    userId: string,
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
    incoming: EntryStatus,
    show: ImportShow,
  ): Promise<EntryStatus> {
    const ref = await this.prisma.mediaExternalId.findUnique({
      where: {
        source_externalId_type: {
          source: source as DbExternalSource,
          externalId: sourceId,
          type,
        },
      },
    });
    if (!ref) return incoming; // upsertFromSource ran just before, so this always exists.

    const existing = await this.entryWriter.findForMerge(
      userId,
      ref.mediaItemId,
    );
    const status = furthestStatus(existing?.status ?? null, incoming);
    const inferredWindow = watchWindow(show, status === "COMPLETED");
    const startedAt = show.startedAt ?? inferredWindow.startedAt;
    const finishedAt = show.finishedAt ?? inferredWindow.finishedAt;
    // Only ever turns favorite ON — an importer never has grounds to unset
    // something the user set manually in the app.
    const favorite = show.favorite === true;
    await this.entryWriter.mergeSeries(userId, ref.mediaItemId, existing, {
      status,
      startedAt,
      finishedAt,
      favorite,
      notes: show.notes,
      ownershipStatus: show.ownershipStatus,
      ownershipSource: show.ownershipSource,
      addedAt: show.addedAt,
    });

    await this.writeRating(
      userId,
      WorkTargetType.MEDIA,
      ref.mediaItemId,
      show.rating,
      show.review,
    );
    return status;
  }
}

/**
 * The item's match: settled by the source already, or resolved now (and only
 * then counted as progress — see `buildPlan`).
 */
async function settle(
  item: { match?: ImportMatchResponseDto | null },
  progress: ProgressReporter,
  resolve: () => Promise<ImportMatchResponseDto | null>,
): Promise<ImportMatchResponseDto | null> {
  if (item.match !== undefined) return item.match;
  const match = await resolve();
  progress.tick();
  return match;
}

/** A rating or completion refused because the title is not out yet. */
function isUnreleased(error: unknown): boolean {
  return (
    error instanceof AppException &&
    (error.code === ErrorCode.LibraryMovieNotReleased ||
      error.code === ErrorCode.LibraryAnimeNotAired)
  );
}

/** Stable per-item id carried through analyze → review → commit. */
export function showKey(show: ImportShow): string {
  const { tvdb, tmdb, imdb, anilist } = show.externalIds;
  if (tvdb) return `tvdb:${tvdb}`;
  if (tmdb) return `tmdb:${tmdb}`;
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

/** A list entry as the matcher's input, which reads nothing else. */
function asMovie(film: ImportListFilm): ImportMovie {
  return { ...film, watched: false, watchedAt: null, rewatchedAt: [] };
}

function asShow(film: ImportListFilm): ImportShow {
  return { title: film.title, externalIds: film.externalIds, episodes: [] };
}

/** Flatten a plan's auto-resolved matches into a key → write-target lookup. */
function indexPlanMatches(
  plan: ImportPlanResponseDto,
): Map<string, ResolvedMatch> {
  const byKey = new Map<string, ResolvedMatch>();

  for (const group of plan.groups) {
    for (const item of group.items) {
      if (item.match && item.match.type) {
        byKey.set(item.key, {
          source: item.match.source as CatalogSource,
          sourceId: item.match.sourceId,
          type: item.match.type,
        });
      }
    }
  }

  return byKey;
}

/** Earliest and latest watch dates; finishedAt only makes sense when complete. */
function watchWindow(
  show: ImportShow,
  completed: boolean,
): { startedAt: Date | null; finishedAt: Date | null } {
  const dates = show.episodes
    .map((e) => e.watchedAt)
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  if (dates.length === 0) return { startedAt: null, finishedAt: null };
  return {
    startedAt: dates[0],
    finishedAt: completed ? dates[dates.length - 1] : null,
  };
}
