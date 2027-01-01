import type { PrismaService } from "../prisma/prisma.service";
import { isAired } from "./airing-status.util";
import type { SeriesState, StateEpisode } from "./series-state.util";

const sameDate = (a: Date | null, b: Date | null) =>
  a?.getTime() === b?.getTime();

/**
 * The only way a series' state (see series-state.util.ts) is written: read
 * under a lock on the entry, changed, and what differs saved. Two requests
 * can't both end the same rewatch. False when `change` refuses, with null.
 */
export async function changeSeriesState(
  prisma: PrismaService,
  userId: string,
  mediaItemId: string,
  change: (
    state: SeriesState,
    episodes: StateEpisode[],
    now: Date,
  ) => SeriesState | null,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "MediaEntry"
      WHERE "userId" = ${userId} AND "mediaItemId" = ${mediaItemId}
      FOR UPDATE
    `;
    if (!locked) return false;

    const now = new Date();
    const entry = await tx.mediaEntry.findUniqueOrThrow({
      where: { id: locked.id },
      select: {
        finishedOnce: true,
        firstFinishedAt: true,
        rewatchStartedAt: true,
        rewatches: { select: { id: true, startedAt: true, finishedAt: true } },
      },
    });
    const episodes = await tx.episode.findMany({
      where: { season: { mediaItemId, number: { gt: 0 } } },
      select: {
        id: true,
        airDate: true,
        watches: { where: { userId }, select: { watchedAt: true } },
      },
    });

    const next = change(
      entry,
      episodes.map((episode) => ({
        id: episode.id,
        aired: isAired(episode, now),
        viewings: episode.watches.map((watch) => watch.watchedAt),
      })),
      now,
    );
    if (!next) return false;

    const kept = new Set(next.rewatches.flatMap(({ id }) => id ?? []));
    const dropped = entry.rewatches.filter(({ id }) => !kept.has(id));

    const added = next.rewatches.filter(({ id }) => id === null);
    const unchanged =
      dropped.length === 0 &&
      added.length === 0 &&
      next.finishedOnce === entry.finishedOnce &&
      sameDate(next.firstFinishedAt, entry.firstFinishedAt) &&
      sameDate(next.rewatchStartedAt, entry.rewatchStartedAt);
    if (unchanged) return true;

    if (dropped.length > 0) {
      await tx.seriesRewatch.deleteMany({
        where: { id: { in: dropped.map(({ id }) => id) } },
      });
    }

    await tx.mediaEntry.update({
      where: { id: locked.id },
      data: {
        finishedOnce: next.finishedOnce,
        firstFinishedAt: next.firstFinishedAt,
        rewatchStartedAt: next.rewatchStartedAt,
        rewatches: {
          create: added.map(({ startedAt, finishedAt }) => ({
            startedAt,
            finishedAt,
          })),
        },
      },
    });
    return true;
  });
}
