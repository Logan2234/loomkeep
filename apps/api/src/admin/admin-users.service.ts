import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type AdminUserLibraryKind,
  type AdminUserSort,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import { type Domain, type Role } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { type Plan, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import { type ParsedPage, toPagedResult } from "../common/pagination.util";
import { effectivePlan } from "../entitlements/entitlement.service";
import { EventsGateway } from "../events/events.gateway";
import { ImportJobService } from "../import/import-job.service";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import { PrismaService } from "../prisma/prisma.service";
import { preferencesOf } from "../users/preferences.util";
import { liftSuspension, saveRole } from "../users/user.writer";
import { itemHrefOrNull } from "../work/item-href.util";
import { ageBracket } from "./admin-accounts-stats.util";
import {
  accountMatches,
  type AdminUserQuery,
  adminUserWhere,
} from "./admin-user-filter.util";
import {
  ADMIN_USER_INCLUDE,
  type AdminUserRow,
  EMPTY_LIBRARY_COUNTS,
  toAdminUserDto,
} from "./admin-user.mapper";
import type {
  AdminUserActivityResponseDto,
  AdminUserDetailResponseDto,
  AdminUserRecentAdditionResponseDto,
} from "./dto/admin-user-detail-response.dto";
import type { AdminUserLibraryEntryResponseDto } from "./dto/admin-user-library-entry-response.dto";
import type { AdminUserLibraryStatsResponseDto } from "./dto/admin-user-library-stats-response.dto";
import type { AdminUserOptionResponseDto } from "./dto/admin-user-option-response.dto";
import type {
  AdminUserLibraryCountsResponseDto,
  AdminUserResponseDto,
} from "./dto/admin-user-response.dto";

const RECENT_COUNT = 5;
const SECURITY_EVENT_COUNT = 10;

/** The admin users table's rows and the account page behind each of them. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsGateway,
    private readonly imports: ImportJobService,
  ) {}

  async list(
    query: AdminUserQuery,
    sort: AdminUserSort,
    descending: boolean,
    { skip, take, limit }: ParsedPage,
  ): Promise<PagedResult<AdminUserResponseDto>> {
    const rows = await this.page(
      adminUserWhere(query),
      sort,
      descending,
      skip,
      take + 1,
    );
    const { items, hasMore } = toPagedResult(rows, limit);
    return { hasMore, items: await this.toRows(items) };
  }

  /** The compact list of the admin pickers; `search` may also be an account's id. */
  async options(
    search: string | undefined,
    { skip, take, limit }: ParsedPage,
  ): Promise<PagedResult<AdminUserOptionResponseDto>> {
    const query = search?.trim();
    const rows = await this.prisma.user.findMany({
      where: query ? { OR: [{ id: query }, ...accountMatches(query)] } : {},
      orderBy: [{ displayName: "asc" }, { id: "asc" }],
      select: { id: true, displayName: true, email: true },
      skip,
      take: take + 1,
    });
    return toPagedResult(rows, limit);
  }

  async requireAccount(
    userId: string,
  ): Promise<{ email: string; locale: string; username: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, locale: true, username: true },
    });

    if (!user) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    }

    return user;
  }

  async setRole(userId: string, role: Role): Promise<Role> {
    return (await saveRole(this.prisma, userId, role)).role;
  }

  async reactivate(userId: string): Promise<void> {
    const { count } = await liftSuspension(this.prisma, userId);

    if (count === 0) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    }
  }

  async libraryStats(
    userId: string,
  ): Promise<AdminUserLibraryStatsResponseDto> {
    const [movies, series, anime, games, books, music, podcasts] =
      await Promise.all([
        this.prisma.mediaEntry.count({
          where: { userId, mediaItem: { type: "MOVIE" } },
        }),
        this.prisma.mediaEntry.count({
          where: { userId, mediaItem: { type: "SERIES" } },
        }),
        this.prisma.mediaEntry.count({
          where: { userId, mediaItem: { type: "ANIME" } },
        }),
        this.prisma.gameEntry.count({ where: { userId } }),
        this.prisma.bookEntry.count({ where: { userId } }),
        this.prisma.musicEntry.count({ where: { userId } }),
        this.prisma.podcastEntry.count({ where: { userId } }),
      ]);

    return {
      movies,
      series,
      anime,
      games,
      books,
      music,
      podcasts,
      total: movies + series + anime + games + books + music + podcasts,
    };
  }

  async library(
    userId: string,
    kind: AdminUserLibraryKind,
    { skip, take, limit }: ParsedPage,
  ): Promise<PagedResult<AdminUserLibraryEntryResponseDto>> {
    const paging = {
      skip,
      take: take + 1,
      orderBy: [
        { createdAt: Prisma.SortOrder.desc },
        { id: Prisma.SortOrder.asc },
      ],
    };
    const item = { title: true, ...CANONICAL_EXTERNAL_ID_SELECT } as const;

    const toDto = (
      row: {
        id: string;
        status: string;
        favorite: boolean;
        createdAt: Date;
      },
      work: { title: string; coverUrl: string | null },
      href: string | null,
    ): AdminUserLibraryEntryResponseDto => ({
      id: row.id,
      title: work.title,
      imageUrl: work.coverUrl,
      href,
      status: row.status,
      favorite: row.favorite,
      addedAt: row.createdAt.toISOString(),
    });

    let items: AdminUserLibraryEntryResponseDto[];

    if (kind === "games") {
      const rows = await this.prisma.gameEntry.findMany({
        where: { userId },
        ...paging,
        include: { gameItem: { select: { ...item, coverUrl: true } } },
      });
      items = rows.map((r) =>
        toDto(r, r.gameItem, itemHrefOrNull("GAMES", r.gameItem)),
      );
    } else if (kind === "books") {
      const rows = await this.prisma.bookEntry.findMany({
        where: { userId },
        ...paging,
        include: { bookItem: { select: { ...item, coverUrl: true } } },
      });
      items = rows.map((r) =>
        toDto(r, r.bookItem, itemHrefOrNull("BOOKS", r.bookItem)),
      );
    } else if (kind === "music") {
      const rows = await this.prisma.musicEntry.findMany({
        where: { userId },
        ...paging,
        include: { musicItem: { select: { ...item, coverUrl: true } } },
      });
      items = rows.map((r) =>
        toDto(r, r.musicItem, itemHrefOrNull("MUSIC", r.musicItem)),
      );
    } else if (kind === "podcasts") {
      const rows = await this.prisma.podcastEntry.findMany({
        where: { userId },
        ...paging,
        include: { podcastItem: { select: { ...item, coverUrl: true } } },
      });
      items = rows.map((r) =>
        toDto(
          r,
          {
            ...r.podcastItem,
            coverUrl: podcastCoverUrl(r.podcastItem.coverUrl),
          },
          itemHrefOrNull("PODCASTS", r.podcastItem),
        ),
      );
    } else {
      const type = (
        { movies: "MOVIE", series: "SERIES", anime: "ANIME" } as const
      )[kind];
      const rows = await this.prisma.mediaEntry.findMany({
        where: { userId, mediaItem: { type } },
        ...paging,
        include: {
          mediaItem: { select: { ...item, coverUrl: true, type: true } },
        },
      });
      items = rows.map((r) =>
        toDto(r, r.mediaItem, itemHrefOrNull("MEDIA", r.mediaItem)),
      );
    }

    return toPagedResult(items, limit);
  }

  /**
   * One page of the accounts matching `where`, in the order the table asks
   * for. `take` is the page size plus one, so the caller can tell whether
   * another page follows.
   */
  private async page(
    where: Prisma.UserWhereInput,
    sort: AdminUserSort,
    descending: boolean,
    skip: number,
    take: number,
  ): Promise<AdminUserRow[]> {
    if (sort === "created" || sort === "active") {
      const direction = descending ? "desc" : "asc";
      return this.prisma.user.findMany({
        where,
        orderBy: [
          sort === "created"
            ? { createdAt: direction }
            : { lastActiveAt: { sort: direction, nulls: "last" } },
          { id: "asc" },
        ],
        skip,
        take,
        include: ADMIN_USER_INCLUDE,
      });
    }

    // Library size spans several tables and an account may have no score row,
    // which one Prisma orderBy can't express: rank the matching ids here.
    // An admin list stays in the thousands of accounts at most.
    const ids = await this.prisma.user.findMany({
      where,
      select: { id: true, score: { select: { xp: true } } },
    });
    const metric =
      sort === "xp"
        ? new Map(ids.map((u) => [u.id, u.score?.xp ?? 0]))
        : await this.libraryTotals(ids.map((u) => u.id));
    const ranked = ids
      .map((u) => u.id)
      .sort(
        (a, b) =>
          ((metric.get(b) ?? 0) - (metric.get(a) ?? 0)) *
            (descending ? 1 : -1) || a.localeCompare(b),
      )
      .slice(skip, skip + take);

    const rows = await this.prisma.user.findMany({
      where: { id: { in: ranked } },
      include: ADMIN_USER_INCLUDE,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ranked.flatMap((id) => byId.get(id) ?? []);
  }

  /** The table rows for `users`, with what a `User` row alone doesn't hold. */
  private async toRows(users: AdminUserRow[]): Promise<AdminUserResponseDto[]> {
    const userIds = users.map((u) => u.id);
    // Most accounts have no entitlement row yet (FREE, see EntitlementService).
    const [entitlements, counts, online] = await Promise.all([
      this.prisma.userEntitlement.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, plan: true, expiresAt: true },
      }),
      this.libraryCounts(userIds),
      this.events.connectedUserIds(),
    ]);
    const entitlementByUserId = new Map(entitlements.map((e) => [e.userId, e]));

    return users.map((u) =>
      toAdminUserDto(u, {
        ...planOf(entitlementByUserId.get(u.id)),
        libraryCounts: counts.get(u.id) ?? EMPTY_LIBRARY_COUNTS,
        online: online.has(u.id),
      }),
    );
  }

  async detail(
    userId: string,
    now = new Date(),
  ): Promise<AdminUserDetailResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: ADMIN_USER_INCLUDE,
    });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminAccountNotFound,
      );
    }

    // A running commit already has its interrupted-until-done record: it is
    // listed once, from the live job.
    const running = this.imports
      .listRunningImports()
      .filter((run) => run.userId === userId);

    const [
      [row],
      activity,
      recoveryCodesLeft,
      apiKeys,
      devices,
      pushSubscriptions,
      events,
      imports,
      recentAdditions,
      achievements,
      sharedListMemberships,
      savedViews,
      decisions,
      reportsFiled,
      blocking,
      blockedBy,
    ] = await Promise.all([
      this.toRows([user]),
      this.activityCounts(userId),
      this.prisma.mfaRecoveryCode.count({ where: { userId } }),
      this.prisma.apiKey.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          suffix: true,
          lastUsedAt: true,
          expiresAt: true,
        },
      }),
      this.prisma.userDevice.findMany({
        where: { userId },
        orderBy: { lastSeenAt: "desc" },
        select: { id: true, userAgent: true, lastSeenAt: true },
      }),
      this.prisma.pushSubscription.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: { id: true, platform: true, userAgent: true, createdAt: true },
      }),
      this.prisma.securityEvent.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: SECURITY_EVENT_COUNT,
        select: { id: true, type: true, createdAt: true },
      }),
      this.prisma.importRun.findMany({
        where: { userId, id: { notIn: running.map((run) => run.id) } },
        orderBy: { finishedAt: "desc" },
        take: RECENT_COUNT,
        select: {
          id: true,
          sourceId: true,
          status: true,
          itemCount: true,
          finishedAt: true,
        },
      }),
      this.recentAdditions(userId),
      this.prisma.userAchievement.count({ where: { userId } }),
      this.prisma.listMember.count({ where: { userId } }),
      this.prisma.savedView.count({ where: { userId } }),
      this.prisma.moderationDecision.findMany({
        where: { subjectUserId: userId },
        orderBy: { decidedAt: "desc" },
        select: {
          id: true,
          measure: true,
          tosClause: true,
          decidedAt: true,
          decidedBy: { select: { displayName: true } },
        },
      }),
      this.prisma.report.count({ where: { reporterId: userId } }),
      this.prisma.block.count({ where: { blockerId: userId } }),
      this.prisma.block.count({ where: { blockedId: userId } }),
    ]);

    const prefs = preferencesOf(user.preferences);
    return {
      user: row,
      journey: {
        onboardedAt: user.onboarding?.onboardedAt?.toISOString() ?? null,
        acquisitionSource: user.onboarding?.acquisitionSource ?? null,
        acquisitionSourceOther: user.onboarding?.acquisitionSourceOther ?? null,
        acceptedTermsVersion: user.consent?.acceptedTermsVersion ?? null,
        acceptedTermsAt: user.consent?.acceptedTermsAt?.toISOString() ?? null,
        ageBracket: user.birthDate ? ageBracket(user.birthDate, now) : null,
      },
      security: {
        passkeys: user._count.webauthnCredentials,
        passwordless: user.mfa?.passwordlessEnabled ?? false,
        recoveryCodesLeft,
        apiKeys: apiKeys.map((k) => ({
          ...k,
          lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
          expiresAt: k.expiresAt?.toISOString() ?? null,
        })),
        devices: devices.map((d) => ({
          ...d,
          lastSeenAt: d.lastSeenAt.toISOString(),
        })),
        pushSubscriptions: pushSubscriptions.map((p) => ({
          ...p,
          createdAt: p.createdAt.toISOString(),
        })),
        events: events.map((e) => ({
          ...e,
          createdAt: e.createdAt.toISOString(),
        })),
      },
      preferences: {
        locale: user.locale,
        timezone: user.timezone,
        watchRegion: prefs.watchRegion,
        watchProviderCount: prefs.watchProviderIds.length,
        notifyEmail: prefs.notifyEmail,
        notifyPush: prefs.notifyPush,
        newsletter: prefs.notifyNewsletter,
        newsletterOptInAt:
          user.consent?.newsletterOptInAt?.toISOString() ?? null,
        profileAccess: user.profileAccess,
        defaultReviewVisibility: prefs.defaultReviewVisibility,
        allowAdultContent: prefs.allowAdultContent,
      },
      imports: [
        ...running.map(({ id, sourceId, itemCount }) => ({
          id,
          sourceId,
          status: "RUNNING" as const,
          itemCount,
          finishedAt: null,
        })),
        ...imports.map((i) => ({
          ...i,
          finishedAt: i.finishedAt.toISOString(),
        })),
      ].slice(0, RECENT_COUNT),
      recentAdditions,
      engagement: { achievements, sharedListMemberships, savedViews },
      activity,
      moderation: {
        decisions: decisions.map((d) => ({
          id: d.id,
          measure: d.measure,
          tosClause: d.tosClause,
          decidedAt: d.decidedAt.toISOString(),
          decidedByName: d.decidedBy?.displayName ?? null,
        })),
        reportsFiled,
        blocking,
        blockedBy,
      },
    };
  }

  /** Counted as the endpoints behind each of them list it. */
  private async activityCounts(
    userId: string,
  ): Promise<AdminUserActivityResponseDto> {
    const [reviews, comments, followers, following, lists, reports] =
      await Promise.all([
        this.prisma.review.count({ where: { userId } }),
        this.prisma.comment.count({
          where: { authorId: userId, deletedAt: null },
        }),
        this.prisma.follow.count({
          where: { followeeId: userId, status: "ACCEPTED" },
        }),
        this.prisma.follow.count({
          where: { followerId: userId, status: "ACCEPTED" },
        }),
        this.prisma.list.count({
          where: { OR: [{ userId }, { members: { some: { userId } } }] },
        }),
        this.prisma.report.count({
          where: {
            OR: [
              { targetOwnerId: userId },
              { targetType: "USER", targetId: userId },
            ],
          },
        }),
      ]);
    return { reviews, comments, followers, following, lists, reports };
  }

  private async libraryCounts(
    userIds: string[],
  ): Promise<Map<string, AdminUserLibraryCountsResponseDto>> {
    const where = { userId: { in: userIds } };
    const [media, games, books, music, podcasts] = await Promise.all([
      this.prisma.mediaEntry.groupBy({ by: ["userId"], where, _count: true }),
      this.prisma.gameEntry.groupBy({ by: ["userId"], where, _count: true }),
      this.prisma.bookEntry.groupBy({ by: ["userId"], where, _count: true }),
      this.prisma.musicEntry.groupBy({ by: ["userId"], where, _count: true }),
      this.prisma.podcastEntry.groupBy({ by: ["userId"], where, _count: true }),
    ]);
    const counts = new Map<string, AdminUserLibraryCountsResponseDto>();

    const add = (
      rows: { userId: string; _count: number }[],
      key: keyof AdminUserLibraryCountsResponseDto,
    ) => {
      for (const r of rows) {
        const current = counts.get(r.userId) ?? { ...EMPTY_LIBRARY_COUNTS };
        current[key] = r._count;
        counts.set(r.userId, current);
      }
    };

    add(media, "media");
    add(games, "games");
    add(books, "books");
    add(music, "music");
    add(podcasts, "podcasts");
    return counts;
  }

  private async libraryTotals(userIds: string[]): Promise<Map<string, number>> {
    const counts = await this.libraryCounts(userIds);
    return new Map(
      [...counts].map(([id, c]) => [
        id,
        c.media + c.games + c.books + c.music + c.podcasts,
      ]),
    );
  }

  private async recentAdditions(
    userId: string,
  ): Promise<AdminUserRecentAdditionResponseDto[]> {
    const recent = {
      where: { userId },
      orderBy: [
        { createdAt: Prisma.SortOrder.desc },
        { id: Prisma.SortOrder.asc },
      ],
      take: RECENT_COUNT,
    };
    const item = {
      select: { title: true, ...CANONICAL_EXTERNAL_ID_SELECT },
    } as const;
    const [media, games, books, music, podcasts] = await Promise.all([
      this.prisma.mediaEntry.findMany({
        ...recent,
        include: { mediaItem: { select: { ...item.select, type: true } } },
      }),
      this.prisma.gameEntry.findMany({
        ...recent,
        include: { gameItem: item },
      }),
      this.prisma.bookEntry.findMany({
        ...recent,
        include: { bookItem: item },
      }),
      this.prisma.musicEntry.findMany({
        ...recent,
        include: { musicItem: item },
      }),
      this.prisma.podcastEntry.findMany({
        ...recent,
        include: { podcastItem: item },
      }),
    ]);

    const toDto = (
      row: { id: string; createdAt: Date },
      { title }: { title: string },
      domain: Domain,
      href: string | null,
    ): AdminUserRecentAdditionResponseDto => ({
      id: row.id,
      title,
      domain,
      href,
      addedAt: row.createdAt.toISOString(),
    });

    return [
      ...media.map((r) =>
        toDto(r, r.mediaItem, "MEDIA", itemHrefOrNull("MEDIA", r.mediaItem)),
      ),
      ...games.map((r) =>
        toDto(r, r.gameItem, "GAMES", itemHrefOrNull("GAMES", r.gameItem)),
      ),
      ...books.map((r) =>
        toDto(r, r.bookItem, "BOOKS", itemHrefOrNull("BOOKS", r.bookItem)),
      ),
      ...music.map((r) =>
        toDto(r, r.musicItem, "MUSIC", itemHrefOrNull("MUSIC", r.musicItem)),
      ),
      ...podcasts.map((r) =>
        toDto(
          r,
          r.podcastItem,
          "PODCASTS",
          itemHrefOrNull("PODCASTS", r.podcastItem),
        ),
      ),
    ]
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
      .slice(0, RECENT_COUNT);
  }
}

/** The plan in force for the admin views, with the end of a premium grant. */
function planOf(
  entitlement: { plan: Plan; expiresAt: Date | null } | undefined,
): { plan: Plan; planExpiresAt: string | null } {
  if (!entitlement) return { plan: "FREE", planExpiresAt: null };
  const plan = effectivePlan(entitlement);
  return {
    plan,
    planExpiresAt:
      plan === "PREMIUM"
        ? (entitlement.expiresAt?.toISOString() ?? null)
        : null,
  };
}
