import { Prisma } from "@prisma/client";
import { mapWithConcurrency } from "../common/concurrency.util";
import { PrismaService } from "../prisma/prisma.service";
import type { ProviderEpisode } from "./providers/provider.types";

/**
 * Brings one season's episodes in line with the provider in a fixed number
 * of queries: read what's stored, insert what's missing, and update only
 * the rows where one of the provider's fields actually moved.
 *
 * It used to be one upsert per episode, strictly sequential — thousands of
 * round-trips for a long-running series, on a path taken both by the
 * 6-hourly cron and by upsertEntry on a synchronous user request. The
 * common case (nothing changed since the last sync) now costs one read.
 *
 * An episode the source no longer lists goes, unless something points at
 * it (a watch, a review, a comment…): those keep their target. A season
 * sent empty is left as it is, as a read gone wrong more likely than a
 * season emptied.
 */
export async function syncEpisodes(
  prisma: PrismaService,
  seasonId: string,
  episodes: ProviderEpisode[],
): Promise<void> {
  if (episodes.length === 0) return;

  const stored = await prisma.episode.findMany({
    where: { seasonId },
    select: {
      number: true,
      title: true,
      airDate: true,
      runtimeMin: true,
      overview: true,
      stillUrl: true,
      voteAverage: true,
      voteCount: true,
      episodeType: true,
    },
  });
  const byNumber = new Map(stored.map((e) => [e.number, e]));
  const listed = new Set(episodes.map((episode) => episode.number));

  const toCreate: Prisma.EpisodeCreateManyInput[] = [];
  const toUpdate: ({ number: number } & EpisodeFields)[] = [];

  for (const episode of episodes) {
    const fields = episodeFields(episode);
    const current = byNumber.get(episode.number);

    if (!current) {
      toCreate.push({ seasonId, number: episode.number, ...fields });
    } else if (episodeChanged(current, fields)) {
      toUpdate.push({ number: episode.number, ...fields });
    }
  }

  if (toCreate.length > 0) {
    // skipDuplicates: a concurrent refresh of the same media can insert the
    // same episodes between the read above and this write — the same race
    // upsertFromSource already adopts rather than fails on.
    await prisma.episode.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
  }

  // Bounded rather than Promise.all: a provider-wide retitling (or a first
  // sync after a listing overhaul) can touch every episode at once, and an
  // unbounded fan-out would empty the connection pool.
  await mapWithConcurrency(
    toUpdate,
    EPISODE_UPDATE_CONCURRENCY,
    ({ number, ...fields }) =>
      prisma.episode.update({
        where: { seasonId_number: { seasonId, number } },
        data: fields,
      }),
  );

  if (stored.some((episode) => !listed.has(episode.number))) {
    await prisma.episode.deleteMany({
      where: {
        seasonId,
        number: { notIn: [...listed] },
        ...UNREFERENCED_EPISODE,
      },
    });
  }
}

// Episode rows whose provider fields actually changed, updated at a time.
// Matches MediaItemService's REFRESH_CONCURRENCY: same pool, same reason to bound it.
const EPISODE_UPDATE_CONCURRENCY = 3;

/**
 * An episode nothing points at: no watch, and no WorkTarget row, which
 * reviews, comments, list items and the rest create on first use. Repeated
 * in the delete itself, so one watched meanwhile stays.
 */
export const UNREFERENCED_EPISODE = {
  watches: { none: {} },
  workTarget: { is: null },
} satisfies Prisma.EpisodeWhereInput;

// Every provider field the episode row mirrors; `airDate` is compared by
// time, the rest by value.
const EPISODE_FIELDS = [
  "title",
  "runtimeMin",
  "overview",
  "stillUrl",
  "voteAverage",
  "voteCount",
  "episodeType",
] as const;

type EpisodeFields = Pick<
  Prisma.EpisodeCreateManyInput,
  (typeof EPISODE_FIELDS)[number]
> & { airDate: Date | null };

export function episodeFields(episode: ProviderEpisode): EpisodeFields {
  return {
    title: episode.title,
    airDate: episode.airDate ? new Date(episode.airDate) : null,
    runtimeMin: episode.runtimeMin,
    overview: episode.overview,
    stillUrl: episode.stillUrl,
    voteAverage: episode.voteAverage,
    voteCount: episode.voteCount,
    episodeType: episode.episodeType,
  };
}

function episodeChanged(current: EpisodeFields, next: EpisodeFields): boolean {
  return (
    current.airDate?.getTime() !== next.airDate?.getTime() ||
    EPISODE_FIELDS.some((field) => current[field] !== next[field])
  );
}
