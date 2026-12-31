import type {
  LibraryEntryDto,
  MediaDetailEpisodeDto,
  MediaDetailSeasonDto,
} from "#lib/api/generated/contracts.js";

/** Aired by `now` — an unknown date counts as aired, like the API does. */
export function isAired(
  episode: Pick<MediaDetailEpisodeDto, "airDate">,
  now: Date,
): boolean {
  return !episode.airDate || new Date(episode.airDate) <= now;
}

const SLICE_SIZE = 100;

/** One page of the episode list: a season, or a slice of a very long one. */
export interface EpisodeTab {
  key: string;
  seasonNumber: number;
  /** Episode numbers of a slice; null for a whole season. */
  range: { from: number; to: number } | null;
  episodes: MediaDetailEpisodeDto[];
}

/**
 * One tab per season, specials last. Only a show with a single regular season
 * over 100 episodes (a long-running anime) is cut into slices of 100: with
 * several seasons each keeps its one tab, however long.
 */
export function episodeTabs(seasons: MediaDetailSeasonDto[]): EpisodeTab[] {
  const withEpisodes = seasons.filter((s) => s.episodes.length > 0);
  const regular = withEpisodes
    .filter((s) => s.number !== 0)
    .sort((a, b) => a.number - b.number);
  const specials = withEpisodes.filter((s) => s.number === 0);
  const whole = (season: MediaDetailSeasonDto): EpisodeTab => ({
    key: `s${season.number}`,
    seasonNumber: season.number,
    range: null,
    episodes: season.episodes,
  });

  if (regular.length !== 1 || regular[0].episodes.length <= SLICE_SIZE) {
    return [...regular, ...specials].map(whole);
  }

  const season = regular[0];
  const slices = new Map<number, MediaDetailEpisodeDto[]>();

  for (const episode of season.episodes) {
    const slice = Math.max(0, Math.floor((episode.number - 1) / SLICE_SIZE));
    slices.set(slice, [...(slices.get(slice) ?? []), episode]);
  }

  const cut = [...slices.entries()]
    .sort(([a], [b]) => a - b)
    .map(([slice, episodes]) => ({
      key: `s${season.number}-${slice}`,
      seasonNumber: season.number,
      range: {
        from: slice * SLICE_SIZE + 1,
        to: Math.max(...episodes.map((e) => e.number)),
      },
      episodes,
    }));
  return [...cut, ...specials.map(whole)];
}

export function tabKeyOf(
  tabs: EpisodeTab[],
  seasonNumber: number,
  episodeNumber: number,
): string | null {
  const tab = tabs.find(
    (t) =>
      t.seasonNumber === seasonNumber &&
      t.episodes.some((e) => e.number === episodeNumber),
  );
  return tab?.key ?? null;
}

type RunEpisode = { seasonNumber: number; episode: MediaDetailEpisodeDto };

function firstInRun(
  seasons: MediaDetailSeasonDto[],
  matches: (episode: MediaDetailEpisodeDto) => boolean,
): RunEpisode | null {
  for (const season of [...seasons]
    .filter((s) => s.number !== 0)
    .sort((a, b) => a.number - b.number)) {
    const episode = season.episodes.find(matches);
    if (episode) return { seasonNumber: season.number, episode };
  }

  return null;
}

/**
 * What the viewing under way is made of: during a rewatch, the episodes seen
 * before it began, as the API counts it; a season out since comes after.
 */
export function viewingSeasons(
  seasons: MediaDetailSeasonDto[],
  entry: Pick<LibraryEntryDto, "rewatching" | "rewatchStartedAt"> | null,
): MediaDetailSeasonDto[] {
  const startedAt = entry?.rewatching && entry.rewatchStartedAt;
  if (!startedAt) return seasons;
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.filter((episode) =>
      episode.watches.some(
        ({ watchedAt }) => !watchedAt || watchedAt < startedAt,
      ),
    ),
  }));
}

/** The first aired, unwatched episode of the regular run. */
export const nextUpEpisode = (seasons: MediaDetailSeasonDto[], now: Date) =>
  firstInRun(seasons, (e) => !e.seen && isAired(e, now));

/**
 * The episode to mark next: the first aired, unwatched one — or, during a
 * rewatch, the one the API picked, every episode being watched already.
 */
export function upNextEpisode(
  seasons: MediaDetailSeasonDto[],
  entry: Pick<LibraryEntryDto, "rewatching" | "rewatchStartedAt" | "progress">,
  now: Date,
  marking?: ReadonlySet<string>,
): RunEpisode | null {
  if (!entry.rewatching) return nextUpEpisode(seasons, now);
  const id = entry.progress?.nextEpisode?.episodeId;
  if (!id) return null;
  // Just marked here, before the API picked another.
  if (marking?.has(id))
    return nextUpEpisode(viewingSeasons(seasons, entry), now);
  return firstInRun(seasons, (e) => e.id === id);
}

/**
 * The seasons as they will be once these episodes are saved as watched: a
 * press shows at once, without waiting for the server.
 */
export function withSeen(
  seasons: MediaDetailSeasonDto[],
  marking: ReadonlySet<string>,
): MediaDetailSeasonDto[] {
  if (marking.size === 0) return seasons;
  const isMarking = (e: MediaDetailEpisodeDto) =>
    !e.seen && !!e.id && marking.has(e.id);
  return seasons.map((season) =>
    season.episodes.some(isMarking)
      ? {
          ...season,
          episodes: season.episodes.map((e) =>
            isMarking(e)
              ? { ...e, seen: true, watchCount: e.watchCount + 1 }
              : e,
          ),
        }
      : season,
  );
}

/**
 * Seeing an episode again on a show watched to the end asks whether the
 * whole show is being rewatched — never while a rewatch is already on.
 */
export function asksRewatch(
  entry: Pick<LibraryEntryDto, "status" | "rewatching"> | null,
  seenBefore: boolean,
): boolean {
  return (
    !!entry &&
    seenBefore &&
    !entry.rewatching &&
    (entry.status === "COMPLETED" || entry.status === "UP_TO_DATE")
  );
}

/** The first unwatched episode still to air. */
export const announcedEpisode = (seasons: MediaDetailSeasonDto[], now: Date) =>
  firstInRun(seasons, (e) => !e.seen && !isAired(e, now));

/**
 * The tab to open on arrival: where the next episode is; else, up to date on a
 * tracked show, the last one of the regular run; else the first.
 */
export function arrivalTabKey(
  tabs: EpisodeTab[],
  seasons: MediaDetailSeasonDto[],
  tracked: boolean,
  now: Date,
): string | null {
  const next = nextUpEpisode(seasons, now);

  if (next) {
    return tabKeyOf(tabs, next.seasonNumber, next.episode.number);
  }

  const regular = tabs.filter((t) => t.seasonNumber !== 0);
  return (tracked ? regular.at(-1) : undefined)?.key ?? tabs[0]?.key ?? null;
}

/** Episode ids between two rows of a list, ends included, unaired ones left out. */
export function selectionRange(
  episodes: MediaDetailEpisodeDto[],
  fromId: string,
  toId: string,
  now: Date,
): string[] {
  const from = episodes.findIndex((e) => e.id === fromId);
  const to = episodes.findIndex((e) => e.id === toId);
  if (from < 0 || to < 0) return [];
  return episodes
    .slice(Math.min(from, to), Math.max(from, to) + 1)
    .filter((e) => isAired(e, now))
    .flatMap((e) => (e.id ? [e.id] : []));
}

/** Which episodes of a selection each bulk action would really touch. */
export function selectionActions(
  episodes: MediaDetailEpisodeDto[],
  now: Date,
): { watch: string[]; rewatch: string[]; unwatch: string[] } {
  const ids = (matches: (e: MediaDetailEpisodeDto) => boolean) =>
    episodes.filter(matches).flatMap((e) => (e.id ? [e.id] : []));
  return {
    watch: ids((e) => !e.seen && isAired(e, now)),
    rewatch: ids((e) => e.watchCount > 0),
    unwatch: ids((e) => e.seen),
  };
}

/** Watched / aired counts over the regular run (specials left out). */
export function runProgress(
  seasons: MediaDetailSeasonDto[],
  now: Date,
): { watched: number; aired: number } {
  const episodes = seasons
    .filter((s) => s.number !== 0)
    .flatMap((s) => s.episodes);
  return {
    watched: episodes.filter((e) => e.seen).length,
    aired: episodes.filter((e) => isAired(e, now)).length,
  };
}

/**
 * The regular episodes *before* this one still unwatched: they drive the
 * catch-up prompt. Specials are not part of the linear run.
 */
export function unwatchedBefore(
  seasons: MediaDetailSeasonDto[],
  seasonNumber: number,
  episodeNumber: number,
): MediaDetailEpisodeDto[] {
  if (seasonNumber === 0) return [];
  return seasons
    .filter((s) => s.number !== 0 && s.number <= seasonNumber)
    .flatMap((s) =>
      s.episodes.filter(
        (e) => !e.seen && (s.number < seasonNumber || e.number < episodeNumber),
      ),
    );
}

const TMDB_SIZED = /(image\.tmdb\.org\/t\/p\/)w\d+\//;

/** A larger size of a TMDB still or poster; other hosts' images as they are. */
export function largeTmdbImage(url: string): string {
  return url.replace(TMDB_SIZED, "$1w780/");
}

/** YouTube's own preview frame for a video. */
export function videoThumbnail(key: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(key)}/hqdefault.jpg`;
}

/**
 * The episodes "previous/next" walks through: the whole regular run, season
 * after season — or the specials on their own, which sit outside it.
 */
export function playlist(
  seasons: MediaDetailSeasonDto[],
  seasonNumber: number,
): { season: number; episode: number }[] {
  return seasons
    .filter((s) => (seasonNumber === 0 ? s.number === 0 : s.number !== 0))
    .sort((a, b) => a.number - b.number)
    .flatMap((s) =>
      s.episodes.map((e) => ({ season: s.number, episode: e.number })),
    );
}

export type EpisodeSlide =
  { kind: "image"; src: string } | { kind: "video"; key: string };

/** An episode's gallery: the main still, its videos, then the other stills. */
export const episodeSlides = (
  images: string[],
  videos: { key: string }[],
): EpisodeSlide[] => [
  ...images.slice(0, 1).map((src) => ({ kind: "image" as const, src })),
  ...videos.map(({ key }) => ({ kind: "video" as const, key })),
  ...images.slice(1).map((src) => ({ kind: "image" as const, src })),
];
