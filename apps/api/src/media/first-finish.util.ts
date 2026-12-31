import type { PrismaService } from "../prisma/prisma.service";
import { airedWhere } from "./airing-status.util";
import { firstFinish } from "./rewatch.util";

/** Marks a series just seen to the end as finished once, dated by its viewings. */
export async function rememberFirstFinish(
  prisma: PrismaService,
  userId: string,
  mediaItemId: string,
): Promise<void> {
  const [episodes, rewatches] = await Promise.all([
    prisma.episode.findMany({
      where: { season: { mediaItemId, number: { gt: 0 } }, ...airedWhere() },
      select: { watches: { where: { userId }, select: { watchedAt: true } } },
    }),
    prisma.seriesRewatch.findMany({
      where: { mediaEntry: { userId, mediaItemId } },
      select: { finishedAt: true },
    }),
  ]);
  await prisma.mediaEntry.update({
    where: { userId_mediaItemId: { userId, mediaItemId } },
    data: {
      finishedOnce: true,
      firstFinishedAt: firstFinish(
        episodes.map((episode) => episode.watches.map((w) => w.watchedAt)),
        rewatches.map((rewatch) => rewatch.finishedAt),
      ),
    },
  });
}
