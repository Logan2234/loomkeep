import { listPath } from "@loomkeep/shared/rules";
import type { PrismaService } from "../prisma/prisma.service";
import {
  type WorkTargetRef,
  resolveWorkSummaries,
  targetKey,
} from "../work/work-summary.queries";
import { ACHIEVEMENTS } from "./achievements/registry";

/**
 * What an XP line is about, stored on the `XpEntry` when it is credited: by
 * the time a revoked line is read back, its source row is usually gone.
 */
export interface XpSubject {
  title: string | null;
  href: string | null;
  data: XpSubjectData;
}

export interface XpSubjectData {
  seasonNumber?: number;
  episodeNumber?: number;
  achievementKey?: string;
  domain?: string;
  /** READING_GOAL_REACHED's goal: how many books, which year. */
  goalTarget?: number;
  goalYear?: number;
}

interface WorkRef extends WorkTargetRef {
  data?: XpSubjectData;
}

/**
 * The `XpEntry.sourceType`s that have a subject to snapshot. The others
 * ("User", "SESSION_DAY", "AdminAdjustment") have nothing to show beyond the
 * reason itself.
 */
export const SUBJECT_SOURCE_TYPES = [
  "EpisodeWatch",
  "Season",
  "MediaEntry",
  "MovieReplay",
  "GameEntry",
  "GamePlaythrough",
  "BookEntry",
  "BookReading",
  "MusicEntry",
  "MusicRelisten",
  "PodcastEntry",
  "PodcastListen",
  "Entry",
  "Review",
  "ReviewVote",
  "Comment",
  "CommentReaction",
  "List",
  "UserAchievement",
  "DOMAIN",
];

/**
 * Resolves the subject of every `sourceIds` of one `sourceType`, in a handful
 * of queries whatever the batch size. A source that no longer exists is
 * missing from the map.
 */
export async function resolveXpSubjects(
  prisma: PrismaService,
  sourceType: string,
  sourceIds: string[],
): Promise<Map<string, XpSubject>> {
  if (sourceIds.length === 0) return new Map();

  switch (sourceType) {
    case "DOMAIN":
      return new Map(
        sourceIds.map((domain) => [
          domain,
          { title: null, href: null, data: { domain } },
        ]),
      );

    case "UserAchievement": {
      const rows = await prisma.userAchievement.findMany({
        where: { id: { in: sourceIds } },
        select: { id: true, key: true },
      });
      // A tiered achievement is named after its family, not its tier.
      return new Map(
        rows.map((row) => [
          row.id,
          {
            title: null,
            href: null,
            data: { achievementKey: ACHIEVEMENTS[row.key]?.tierOf ?? row.key },
          },
        ]),
      );
    }

    case "List": {
      const rows = await prisma.list.findMany({
        where: { id: { in: sourceIds } },
        select: { id: true, title: true },
      });
      return new Map(
        rows.map((row) => [
          row.id,
          { title: row.title, href: listPath(row.id), data: {} },
        ]),
      );
    }

    default:
      return describeWorks(
        prisma,
        await workRefs(prisma, sourceType, sourceIds),
      );
  }
}

async function workRefs(
  prisma: PrismaService,
  sourceType: string,
  ids: string[],
): Promise<Map<string, WorkRef>> {
  const where = { id: { in: ids } };

  switch (sourceType) {
    case "EpisodeWatch": {
      const rows = await prisma.episodeWatch.findMany({
        where,
        select: {
          id: true,
          episode: {
            select: {
              number: true,
              season: { select: { number: true, mediaItemId: true } },
            },
          },
        },
      });
      return refs(rows, (row) => ({
        targetType: "MEDIA",
        targetId: row.episode.season.mediaItemId,
        data: {
          seasonNumber: row.episode.season.number,
          episodeNumber: row.episode.number,
        },
      }));
    }

    case "Season": {
      const rows = await prisma.season.findMany({
        where,
        select: { id: true, number: true, mediaItemId: true },
      });
      return refs(rows, (row) => ({
        targetType: "MEDIA",
        targetId: row.mediaItemId,
        data: { seasonNumber: row.number },
      }));
    }

    case "MediaEntry":
      return refs(
        await prisma.mediaEntry.findMany({
          where,
          select: { id: true, mediaItemId: true },
        }),
        (row) => work("MEDIA", row.mediaItemId),
      );

    case "MovieReplay":
      return refs(
        await prisma.movieReplay.findMany({
          where,
          select: { id: true, mediaEntry: { select: { mediaItemId: true } } },
        }),
        (row) => work("MEDIA", row.mediaEntry.mediaItemId),
      );

    case "GameEntry":
      return refs(
        await prisma.gameEntry.findMany({
          where,
          select: { id: true, gameItemId: true },
        }),
        (row) => work("GAME", row.gameItemId),
      );

    case "GamePlaythrough":
      return refs(
        await prisma.gamePlaythrough.findMany({
          where,
          select: { id: true, gameEntry: { select: { gameItemId: true } } },
        }),
        (row) => work("GAME", row.gameEntry.gameItemId),
      );

    case "BookEntry":
      return refs(
        await prisma.bookEntry.findMany({
          where,
          select: { id: true, bookItemId: true },
        }),
        (row) => work("BOOK", row.bookItemId),
      );

    case "BookReading":
      return refs(
        await prisma.bookReading.findMany({
          where,
          select: { id: true, bookEntry: { select: { bookItemId: true } } },
        }),
        (row) => work("BOOK", row.bookEntry.bookItemId),
      );

    case "MusicEntry":
      return refs(
        await prisma.musicEntry.findMany({
          where,
          select: { id: true, musicItemId: true },
        }),
        (row) => work("MUSIC", row.musicItemId),
      );

    case "MusicRelisten":
      return refs(
        await prisma.musicRelisten.findMany({
          where,
          select: { id: true, musicEntry: { select: { musicItemId: true } } },
        }),
        (row) => work("MUSIC", row.musicEntry.musicItemId),
      );

    case "PodcastEntry":
      return refs(
        await prisma.podcastEntry.findMany({
          where,
          select: { id: true, podcastItemId: true },
        }),
        (row) => work("PODCAST", row.podcastItemId),
      );

    case "PodcastListen":
      return refs(
        await prisma.podcastListen.findMany({
          where,
          select: { id: true, episode: { select: { podcastItemId: true } } },
        }),
        (row) => work("PODCAST", row.episode.podcastItemId),
      );

    // WORK_ADDED is credited for whichever entry table the work went into.
    case "Entry": {
      const found = await Promise.all(
        [
          "MediaEntry",
          "GameEntry",
          "BookEntry",
          "MusicEntry",
          "PodcastEntry",
        ].map((type) => workRefs(prisma, type, ids)),
      );
      return new Map(found.flatMap((map) => [...map]));
    }

    case "Review":
      return refs(
        await prisma.review.findMany({
          where,
          select: { id: true, targetType: true, targetId: true },
        }),
        (row) => work(row.targetType, row.targetId),
      );

    case "ReviewVote": {
      const rows = await prisma.reviewVote.findMany({
        where,
        select: {
          id: true,
          review: { select: { targetType: true, targetId: true } },
        },
      });
      return refs(rows, (row) =>
        work(row.review.targetType, row.review.targetId),
      );
    }

    case "Comment":
      return refs(
        await prisma.comment.findMany({
          where,
          select: { id: true, targetType: true, targetId: true },
        }),
        (row) => work(row.targetType, row.targetId),
      );

    case "CommentReaction": {
      const rows = await prisma.commentReaction.findMany({
        where,
        select: {
          id: true,
          comment: { select: { targetType: true, targetId: true } },
        },
      });
      return refs(rows, (row) =>
        work(row.comment.targetType, row.comment.targetId),
      );
    }

    default:
      return new Map();
  }
}

/**
 * A review or a comment can target a season or an episode: its subject is the
 * series, with the numbers kept as data.
 */
async function describeWorks(
  prisma: PrismaService,
  refsBySource: Map<string, WorkRef>,
): Promise<Map<string, XpSubject>> {
  const works = await resolveWorkSummaries(prisma, [...refsBySource.values()]);
  const out = new Map<string, XpSubject>();

  for (const [sourceId, ref] of refsBySource) {
    const work = works.get(targetKey(ref));
    if (!work) continue;
    const { title, href, seasonNumber, episodeNumber } = work;
    out.set(sourceId, {
      title,
      href,
      data: {
        ...(seasonNumber !== undefined && { seasonNumber }),
        ...(episodeNumber !== undefined && { episodeNumber }),
        ...ref.data,
      },
    });
  }

  return out;
}

function work(targetType: string, targetId: string): WorkRef {
  return { targetType, targetId };
}

function refs<T extends { id: string }>(
  rows: T[],
  toRef: (row: T) => WorkRef,
): Map<string, WorkRef> {
  return new Map(rows.map((row) => [row.id, toRef(row)]));
}
