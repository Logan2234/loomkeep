import { ErrorCode } from "@loomkeep/shared/catalog";
import { type MessageWorkKind } from "@loomkeep/shared/contracts";
import { type Domain, type WorkTargetType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import {
  CANONICAL_EXTERNAL_ID_SELECT,
  canonicalExternalId,
} from "../common/external-id.util";
import { isForeignKeyViolation } from "../common/prisma-error.util";
import { PrismaService } from "../prisma/prisma.service";
import { DomainGateService } from "../users/domain-gate.service";
import type { WorkThreadResponseDto } from "./dto/chat-response.dto";

/** Discussions the "Œuvres" tab lists, at most. */
const WORK_THREADS_MAX = 50;

type ThreadRow = {
  targetType: WorkTargetType;
  targetId: string;
  mineAt: Date;
  lastAt: Date | null;
  unread: bigint;
  muted: boolean;
  pinned: boolean;
  readAt: Date | null;
};

/** The discussions each domain holds: a series' seasons and episodes too. */
const TARGETS_OF: Partial<Record<Domain, WorkTargetType[]>> = {
  MEDIA: ["MEDIA", "SEASON", "EPISODE"],
  GAMES: ["GAME"],
  BOOKS: ["BOOK"],
  MUSIC: ["MUSIC"],
};

type Described = Pick<
  WorkThreadResponseDto,
  "title" | "kind" | "seasonNumber" | "episodeNumber" | "imageUrl" | "href"
> & { libraryKey: string | null };

const key = (type: string, id: string) => `${type}:${id}`;

/**
 * Works' discussions as Messages shows them: the ones a member wrote in or
 * was mentioned in, latest of their own activity first, with what's unread
 * since they last read — or, before that, since their own last word. The
 * comments stay in their own table and API: only their reading is tracked
 * here.
 */
@Injectable()
export class WorkThreadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domains: DomainGateService,
  ) {}

  async list(userId: string): Promise<WorkThreadResponseDto[]> {
    const rows = await this.threads(userId);
    return this.toDtos(userId, rows);
  }

  /** One discussion, followed or not yet: opening it from a work's page. */
  async get(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<WorkThreadResponseDto | null> {
    const followed = (
      await this.threads(userId, { targetType, targetId })
    ).find((row) => row.targetType === targetType && row.targetId === targetId);
    const [dto] = await this.toDtos(userId, [
      followed ?? {
        targetType,
        targetId,
        mineAt: new Date(0),
        lastAt: null,
        unread: 0n,
        muted: false,
        pinned: false,
        readAt: null,
      },
    ]);
    return dto ?? null;
  }

  async unreadTotal(userId: string): Promise<number> {
    const rows = await this.threads(userId);
    return rows
      .filter((row) => !row.muted)
      .reduce((sum, row) => sum + Number(row.unread), 0);
  }

  /** Unread again from one of its comments on, as a conversation can be. */
  async markUnreadFrom(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    commentId: string,
  ): Promise<void> {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, targetType, targetId, deletedAt: null },
      select: { createdAt: true },
    });

    if (!comment) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.CommentNotFound);
    }

    const lastReadAt = new Date(comment.createdAt.getTime() - 1);
    await this.prisma.commentThreadRead.upsert({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      update: { lastReadAt },
      create: { userId, targetType, targetId, lastReadAt },
    });
  }

  async setMuted(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    muted: boolean,
  ): Promise<void> {
    const mutedAt = muted ? new Date() : null;
    await this.writeRead(userId, targetType, targetId, { mutedAt });
  }

  async setPinned(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    pinned: boolean,
  ): Promise<void> {
    const pinnedAt = pinned ? new Date() : null;
    await this.writeRead(userId, targetType, targetId, { pinnedAt });
  }

  /**
   * Off the "Œuvres" tab until the member writes in the discussion or is
   * mentioned in it again. Read on the way out and unpinned, as a
   * conversation removed from the list is.
   */
  async unfollow(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    const now = new Date();
    await this.writeRead(userId, targetType, targetId, {
      unfollowedAt: now,
      lastReadAt: now,
      pinnedAt: null,
    });
  }

  async markRead(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    await this.writeRead(userId, targetType, targetId, {
      lastReadAt: new Date(),
    });
  }

  /**
   * Creates or updates the member's marker on a work's discussion. A target
   * that does not exist fails on the WorkTarget foreign key
   * (docs/adr/0014-work-target-hub.md): a 404, not a 500.
   */
  private async writeRead(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    data: {
      lastReadAt?: Date;
      mutedAt?: Date | null;
      pinnedAt?: Date | null;
      unfollowedAt?: Date | null;
    },
  ): Promise<void> {
    try {
      await this.prisma.commentThreadRead.upsert({
        where: {
          userId_targetType_targetId: { userId, targetType, targetId },
        },
        update: data,
        create: { userId, targetType, targetId, ...data },
      });
    } catch (err) {
      if (!isForeignKeyViolation(err)) throw err;
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ChatWorkNotFound);
    }
  }

  // A mention counts from just before it, so the comment holding it is
  // unread; a discussion the member wrote in, from their last word. Only the
  // domains the member keeps on: a turned-off one has no page to open. One
  // they stopped following stays out until they write or are mentioned
  // again — unless it's the one asked for (`only`), opened from its page.
  private async threads(
    userId: string,
    only?: { targetType: WorkTargetType; targetId: string },
  ): Promise<ThreadRow[]> {
    const types = (await this.domains.getEnabledDomains(userId)).flatMap(
      (domain) => TARGETS_OF[domain] ?? [],
    );
    if (types.length === 0) return [];

    return this.prisma.$queryRaw<ThreadRow[]>`
      WITH mine AS (
        SELECT c."targetType", c."targetId", MAX(c."createdAt") AS at
        FROM "Comment" c
        WHERE c."authorId" = ${userId} AND c."deletedAt" IS NULL
          AND c."targetType"::text = ANY(${types})
        GROUP BY c."targetType", c."targetId"
        UNION ALL
        SELECT c."targetType", c."targetId",
          MAX(m."createdAt") - INTERVAL '1 millisecond' AS at
        FROM "CommentMention" m
        JOIN "Comment" c ON c.id = m."commentId"
        WHERE m."userId" = ${userId} AND c."deletedAt" IS NULL
          AND c."targetType"::text = ANY(${types})
        GROUP BY c."targetType", c."targetId"
      ), threads AS (
        SELECT "targetType", "targetId", MAX(at) AS "mineAt"
        FROM mine
        GROUP BY "targetType", "targetId"
      )
      SELECT t."targetType", t."targetId", t."mineAt",
        r."mutedAt" IS NOT NULL AS muted,
        r."pinnedAt" IS NOT NULL AS pinned,
        COALESCE(r."lastReadAt", t."mineAt") AS "readAt",
        (
          SELECT MAX(c."createdAt") FROM "Comment" c
          WHERE c."targetType" = t."targetType"
            AND c."targetId" = t."targetId"
            AND c."deletedAt" IS NULL
        ) AS "lastAt",
        (
          SELECT COUNT(*) FROM "Comment" c
          WHERE c."targetType" = t."targetType"
            AND c."targetId" = t."targetId"
            AND c."deletedAt" IS NULL
            AND c."authorId" IS DISTINCT FROM ${userId}
            AND c."createdAt" > COALESCE(r."lastReadAt", t."mineAt")
            AND NOT EXISTS (
              SELECT 1 FROM "Block" b
              WHERE (b."blockerId" = ${userId} AND b."blockedId" = c."authorId")
                 OR (b."blockerId" = c."authorId" AND b."blockedId" = ${userId})
            )
        ) AS unread
      FROM threads t
      LEFT JOIN "CommentThreadRead" r
        ON r."userId" = ${userId}
        AND r."targetType" = t."targetType"
        AND r."targetId" = t."targetId"
      WHERE ${
        only
          ? Prisma.sql`t."targetType" = ${only.targetType}::"WorkTargetType" AND t."targetId" = ${only.targetId}`
          : Prisma.sql`(r."unfollowedAt" IS NULL OR t."mineAt" > r."unfollowedAt")`
      }
      ORDER BY r."pinnedAt" DESC NULLS LAST, t."mineAt" DESC
      LIMIT ${WORK_THREADS_MAX}
    `;
  }

  private async toDtos(
    userId: string,
    rows: ThreadRow[],
  ): Promise<WorkThreadResponseDto[]> {
    if (rows.length === 0) return [];
    const [described, lastComments] = await Promise.all([
      this.describe(rows),
      this.lastComments(rows),
    ]);
    const tracked = await this.tracked(userId, [...described.values()]);

    return rows.flatMap((row) => {
      const target = described.get(key(row.targetType, row.targetId));
      if (!target) return [];
      const last = lastComments.get(key(row.targetType, row.targetId));
      const { libraryKey, ...work } = target;

      return [
        {
          targetType: row.targetType,
          targetId: row.targetId,
          ...work,
          unread: Number(row.unread),
          muted: row.muted,
          pinned: row.pinned,
          lastReadAt: row.readAt?.toISOString() ?? null,
          canParticipate: !!libraryKey && tracked.has(libraryKey),
          lastActivityAt: (row.lastAt ?? row.mineAt).toISOString(),
          lastComment: last
            ? {
                authorName: last.displayName,
                mine: last.authorId === userId,
                text: last.spoilerTag ? null : last.text,
              }
            : null,
        },
      ];
    });
  }

  private async lastComments(rows: ThreadRow[]) {
    const latest = await this.prisma.$queryRaw<
      {
        targetType: string;
        targetId: string;
        text: string | null;
        spoilerTag: boolean;
        authorId: string | null;
        displayName: string | null;
      }[]
    >`
      SELECT DISTINCT ON (c."targetType", c."targetId")
        c."targetType", c."targetId", c.text, c."spoilerTag", c."authorId",
        u."displayName"
      FROM "Comment" c
      LEFT JOIN "User" u ON u.id = c."authorId"
      WHERE c."deletedAt" IS NULL
        AND (c."targetType", c."targetId") IN (${Prisma.join(
          rows.map(
            (row) =>
              Prisma.sql`(${row.targetType}::"WorkTargetType", ${row.targetId})`,
          ),
        )})
      ORDER BY c."targetType", c."targetId", c."createdAt" DESC
    `;
    return new Map(latest.map((c) => [key(c.targetType, c.targetId), c]));
  }

  /** Title, poster and page of each target, batched per kind. */
  private async describe(rows: ThreadRow[]): Promise<Map<string, Described>> {
    const idsOf = (type: WorkTargetType) =>
      rows.filter((r) => r.targetType === type).map((r) => r.targetId);
    const out = new Map<string, Described>();
    const mediaSelect = {
      id: true,
      title: true,
      coverUrl: true,
      type: true,
      ...CANONICAL_EXTERNAL_ID_SELECT,
    } satisfies Prisma.MediaItemSelect;

    const mediaHref = (item: {
      type: string;
      canonicalSource: string;
      externalIds: { source: string; externalId: string }[];
    }) => {
      const sourceId = canonicalExternalId(item, item.externalIds);
      return sourceId
        ? `/app/media/${item.type.toLowerCase()}/${sourceId}`
        : null;
    };

    const [media, seasons, episodes, games, books, music] = await Promise.all([
      this.prisma.mediaItem.findMany({
        where: { id: { in: idsOf("MEDIA") } },
        select: mediaSelect,
      }),
      this.prisma.season.findMany({
        where: { id: { in: idsOf("SEASON") } },
        select: { id: true, number: true, mediaItem: { select: mediaSelect } },
      }),
      this.prisma.episode.findMany({
        where: { id: { in: idsOf("EPISODE") } },
        select: {
          id: true,
          number: true,
          season: {
            select: { number: true, mediaItem: { select: mediaSelect } },
          },
        },
      }),
      this.prisma.gameItem.findMany({
        where: { id: { in: idsOf("GAME") } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      }),
      this.prisma.bookItem.findMany({
        where: { id: { in: idsOf("BOOK") } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      }),
      this.prisma.musicItem.findMany({
        where: { id: { in: idsOf("MUSIC") } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      }),
    ]);

    for (const item of media) {
      out.set(key("MEDIA", item.id), {
        title: item.title,
        kind: item.type as MessageWorkKind,
        seasonNumber: null,
        episodeNumber: null,
        imageUrl: item.coverUrl,
        href: mediaHref(item),
        libraryKey: key("MEDIA", item.id),
      });
    }

    for (const season of seasons) {
      const item = season.mediaItem;
      out.set(key("SEASON", season.id), {
        title: item.title,
        kind: item.type as MessageWorkKind,
        seasonNumber: season.number,
        episodeNumber: null,
        imageUrl: item.coverUrl,
        href: mediaHref(item),
        libraryKey: key("MEDIA", item.id),
      });
    }

    for (const episode of episodes) {
      const item = episode.season.mediaItem;
      const page = mediaHref(item);
      out.set(key("EPISODE", episode.id), {
        title: item.title,
        kind: item.type as MessageWorkKind,
        seasonNumber: episode.season.number,
        episodeNumber: episode.number,
        imageUrl: item.coverUrl,
        href: page
          ? `${page}#s${episode.season.number}e${episode.number}`
          : null,
        libraryKey: key("MEDIA", item.id),
      });
    }

    const domain = (
      type: "GAME" | "BOOK" | "MUSIC",
      section: string,
      items: {
        id: string;
        title: string;
        coverUrl: string | null;
        canonicalSource: string;
        externalIds: { source: string; externalId: string }[];
      }[],
    ) => {
      for (const item of items) {
        const sourceId = canonicalExternalId(item, item.externalIds);
        out.set(key(type, item.id), {
          title: item.title,
          kind: type,
          seasonNumber: null,
          episodeNumber: null,
          imageUrl: item.coverUrl,
          href: sourceId ? `/app/${section}/${sourceId}` : null,
          libraryKey: key(type, item.id),
        });
      }
    };

    domain("GAME", "games", games);
    domain("BOOK", "books", books);
    domain("MUSIC", "music", music);

    return out;
  }

  /** Library entries the member holds among these works. */
  private async tracked(
    userId: string,
    works: Described[],
  ): Promise<Set<string>> {
    const idsOf = (type: string) =>
      works.flatMap((w) =>
        w.libraryKey?.startsWith(`${type}:`)
          ? [w.libraryKey.slice(type.length + 1)]
          : [],
      );
    const [media, games, books, music] = await Promise.all([
      this.prisma.mediaEntry.findMany({
        where: { userId, mediaItemId: { in: idsOf("MEDIA") } },
        select: { mediaItemId: true },
      }),
      this.prisma.gameEntry.findMany({
        where: { userId, gameItemId: { in: idsOf("GAME") } },
        select: { gameItemId: true },
      }),
      this.prisma.bookEntry.findMany({
        where: { userId, bookItemId: { in: idsOf("BOOK") } },
        select: { bookItemId: true },
      }),
      this.prisma.musicEntry.findMany({
        where: { userId, musicItemId: { in: idsOf("MUSIC") } },
        select: { musicItemId: true },
      }),
    ]);
    return new Set([
      ...media.map((e) => key("MEDIA", e.mediaItemId)),
      ...games.map((e) => key("GAME", e.gameItemId)),
      ...books.map((e) => key("BOOK", e.bookItemId)),
      ...music.map((e) => key("MUSIC", e.musicItemId)),
    ]);
  }
}
