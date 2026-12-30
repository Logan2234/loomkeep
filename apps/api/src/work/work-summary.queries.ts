import type { MessageWorkKind } from "@loomkeep/shared/contracts";
import { WorkTargetType } from "@loomkeep/shared/enums";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import type { PrismaService } from "../prisma/prisma.service";
import { itemHrefOrNull } from "./item-href.util";

/** What a row points at: a work, a season or an episode. */
export interface WorkTargetRef {
  targetType: string;
  targetId: string;
}

/** A target as it's shown away from its page; a season or an episode is its series, with its numbers. */
export interface WorkSummary {
  title: string;
  imageUrl: string | null;
  /** The work's page; null when the item misses its canonical id. */
  href: string | null;
  /** A media's own type, otherwise its domain. */
  kind: MessageWorkKind;
  /** The work itself: a season's or an episode's series. */
  work: WorkTargetRef;
  seasonNumber?: number;
  episodeNumber?: number;
}

/** The ids of the targets of one type, each once. */
export const targetIds = (
  targets: readonly WorkTargetRef[],
  type: string,
): string[] => [
  ...new Set(
    targets.filter((t) => t.targetType === type).map((t) => t.targetId),
  ),
];

export const targetKey = ({ targetType, targetId }: WorkTargetRef): string =>
  `${targetType}:${targetId}`;

const ITEM_SELECT = {
  id: true,
  title: true,
  coverUrl: true,
  ...CANONICAL_EXTERNAL_ID_SELECT,
} as const;

/**
 * The summary of every target that still exists, by {@link targetKey}: one
 * query per kind asked for, whatever the number of rows.
 */
export async function resolveWorkSummaries(
  prisma: PrismaService,
  targets: WorkTargetRef[],
): Promise<Map<string, WorkSummary>> {
  const idsOf = (type: WorkTargetType) => targetIds(targets, type);
  const summaries = new Map<string, WorkSummary>();

  const add = (
    targetType: WorkTargetType,
    item: { id: string; title: string; coverUrl: string | null },
    kind: MessageWorkKind,
    href: string | null,
  ) => {
    const work = { targetType, targetId: item.id };
    summaries.set(targetKey(work), {
      title: item.title,
      imageUrl: item.coverUrl,
      href,
      kind,
      work,
    });
  };

  const media = async () => {
    const seasonIds = idsOf(WorkTargetType.SEASON);
    const episodeIds = idsOf(WorkTargetType.EPISODE);
    const [seasons, episodes] = await Promise.all([
      seasonIds.length
        ? prisma.season.findMany({
            where: { id: { in: seasonIds } },
            select: { id: true, number: true, mediaItemId: true },
          })
        : [],
      episodeIds.length
        ? prisma.episode.findMany({
            where: { id: { in: episodeIds } },
            select: {
              id: true,
              number: true,
              season: { select: { number: true, mediaItemId: true } },
            },
          })
        : [],
    ]);

    const ids = new Set([
      ...idsOf(WorkTargetType.MEDIA),
      ...seasons.map((s) => s.mediaItemId),
      ...episodes.map((e) => e.season.mediaItemId),
    ]);
    if (ids.size === 0) return;

    const items = await prisma.mediaItem.findMany({
      where: { id: { in: [...ids] } },
      select: { ...ITEM_SELECT, type: true },
    });

    for (const item of items) {
      add(WorkTargetType.MEDIA, item, item.type, itemHrefOrNull("MEDIA", item));
    }

    const seriesOf = (mediaItemId: string) =>
      summaries.get(
        targetKey({ targetType: WorkTargetType.MEDIA, targetId: mediaItemId }),
      );

    for (const season of seasons) {
      const series = seriesOf(season.mediaItemId);
      if (!series) continue;
      summaries.set(
        targetKey({ targetType: WorkTargetType.SEASON, targetId: season.id }),
        { ...series, seasonNumber: season.number },
      );
    }

    for (const episode of episodes) {
      const series = seriesOf(episode.season.mediaItemId);
      if (!series) continue;
      summaries.set(
        targetKey({ targetType: WorkTargetType.EPISODE, targetId: episode.id }),
        {
          ...series,
          seasonNumber: episode.season.number,
          episodeNumber: episode.number,
        },
      );
    }
  };

  const games = async () => {
    const ids = idsOf(WorkTargetType.GAME);
    if (ids.length === 0) return;
    const items = await prisma.gameItem.findMany({
      where: { id: { in: ids } },
      select: ITEM_SELECT,
    });

    for (const item of items) {
      add(WorkTargetType.GAME, item, "GAME", itemHrefOrNull("GAMES", item));
    }
  };

  const books = async () => {
    const ids = idsOf(WorkTargetType.BOOK);
    if (ids.length === 0) return;
    const items = await prisma.bookItem.findMany({
      where: { id: { in: ids } },
      select: ITEM_SELECT,
    });

    for (const item of items) {
      add(WorkTargetType.BOOK, item, "BOOK", itemHrefOrNull("BOOKS", item));
    }
  };

  const music = async () => {
    const ids = idsOf(WorkTargetType.MUSIC);
    if (ids.length === 0) return;
    const items = await prisma.musicItem.findMany({
      where: { id: { in: ids } },
      select: ITEM_SELECT,
    });

    for (const item of items) {
      add(WorkTargetType.MUSIC, item, "MUSIC", itemHrefOrNull("MUSIC", item));
    }
  };

  const podcasts = async () => {
    const ids = idsOf(WorkTargetType.PODCAST);
    if (ids.length === 0) return;
    const items = await prisma.podcastItem.findMany({
      where: { id: { in: ids } },
      select: ITEM_SELECT,
    });

    for (const item of items) {
      add(
        WorkTargetType.PODCAST,
        { ...item, coverUrl: podcastCoverUrl(item.coverUrl) },
        "PODCAST",
        itemHrefOrNull("PODCASTS", item),
      );
    }
  };

  await Promise.all([media(), games(), books(), music(), podcasts()]);
  return summaries;
}

/** The summary of one work; null when it's gone, and for a season or an episode, which have no page of their own. */
export async function resolveWorkSummary(
  prisma: PrismaService,
  target: WorkTargetRef,
): Promise<WorkSummary | null> {
  if (
    target.targetType === WorkTargetType.SEASON ||
    target.targetType === WorkTargetType.EPISODE
  ) {
    return null;
  }

  const summaries = await resolveWorkSummaries(prisma, [target]);
  return summaries.get(targetKey(target)) ?? null;
}
