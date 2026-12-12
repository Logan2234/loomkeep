import { ProfileAccess } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { notSuspended } from "../users/suspension.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import { BlockService } from "./block.service";
import type { MemberResponseDto } from "./dto/member-response.dto";
import type { MemberSuggestionsResponseDto } from "./dto/member-suggestions-response.dto";
import { FollowService } from "./follow.service";

export const MEMBER_QUERY_MIN_LENGTH = 2;
const SEARCH_LIMIT = 20;
// Matches beyond the first ones, ranked by mutual friends before the cut.
const SEARCH_POOL = 60;
const SUGGESTION_LIMIT = 10;
const SUGGESTION_POOL = 500;
const MUTUAL_NAMES = 2;

type MemberRow = Prisma.UserGetPayload<{ select: typeof USER_SUMMARY_SELECT }>;
type Mutuals = { count: number; names: string[] };

/**
 * Finding other members (SOC-01). A Figurant, a suspended account and a
 * block in either direction never come back; an account that turned
 * `discoverable` off comes back only to the viewer's friends, and is never
 * suggested.
 */
@Injectable()
export class MemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly follow: FollowService,
    private readonly blocks: BlockService,
  ) {}

  /** By display name or username: the viewer's friends first, then by mutual friends. */
  async search(viewerId: string, query: string): Promise<MemberResponseDto[]> {
    const text = query.trim().replace(/^@/, "");
    if (text.length < MEMBER_QUERY_MIN_LENGTH) return [];

    const friendIds = await this.follow.listFriendIds(viewerId);
    const matches: Prisma.UserWhereInput = {
      OR: [
        { username: { contains: text, mode: "insensitive" } },
        { displayName: { contains: text, mode: "insensitive" } },
      ],
    };
    const [friends, others] = await Promise.all([
      this.findReachable(viewerId, {
        AND: [matches, { id: { in: friendIds } }],
      }),
      this.findReachable(
        viewerId,
        {
          AND: [matches, { id: { notIn: friendIds } }, { discoverable: true }],
        },
        SEARCH_POOL,
      ),
    ]);

    const members = await this.describe(viewerId, friendIds, [
      ...friends,
      ...others,
    ]);
    const friendSet = new Set(friendIds);
    return members
      .sort(
        (a, b) =>
          Number(friendSet.has(b.id)) - Number(friendSet.has(a.id)) ||
          b.mutualCount - a.mutualCount ||
          a.displayName.localeCompare(b.displayName),
      )
      .slice(0, SEARCH_LIMIT);
  }

  async suggestions(viewerId: string): Promise<MemberSuggestionsResponseDto> {
    const [friendIds, outgoing] = await Promise.all([
      this.follow.listFriendIds(viewerId),
      this.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followeeId: true },
      }),
    ]);
    const alreadyAsked = [viewerId, ...outgoing.map((f) => f.followeeId)];

    const [pool, followerRows] = await Promise.all([
      this.prisma.follow.findMany({
        where: {
          followeeId: { in: friendIds },
          followerId: { notIn: alreadyAsked },
          status: "ACCEPTED",
        },
        distinct: ["followerId"],
        take: SUGGESTION_POOL,
        select: { followerId: true },
      }),
      this.prisma.follow.findMany({
        where: {
          followeeId: viewerId,
          followerId: { notIn: alreadyAsked },
          status: "ACCEPTED",
        },
        orderBy: { createdAt: "desc" },
        take: SUGGESTION_LIMIT,
        select: { followerId: true },
      }),
    ]);

    const [candidates, followers] = await Promise.all([
      this.findReachable(
        viewerId,
        { id: { in: pool.map((f) => f.followerId) }, discoverable: true },
        SUGGESTION_POOL,
      ),
      this.findReachable(viewerId, {
        id: { in: followerRows.map((f) => f.followerId) },
        discoverable: true,
      }),
    ]);

    const [friendsOfFriends, followerMembers] = await Promise.all([
      this.describe(viewerId, friendIds, candidates),
      this.describe(viewerId, friendIds, followers),
    ]);
    return {
      friendsOfFriends: friendsOfFriends
        .filter((m) => m.mutualCount > 0)
        .sort(
          (a, b) =>
            b.mutualCount - a.mutualCount ||
            a.displayName.localeCompare(b.displayName),
        )
        .slice(0, SUGGESTION_LIMIT),
      followers: followerMembers.sort((a, b) =>
        (b.followedYouAt ?? "").localeCompare(a.followedYouAt ?? ""),
      ),
    };
  }

  private async findReachable(
    viewerId: string,
    where: Prisma.UserWhereInput,
    take = SEARCH_LIMIT,
  ): Promise<MemberRow[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        AND: [
          where,
          notSuspended(),
          { id: { not: viewerId } },
          { profileAccess: { not: ProfileAccess.GHOST } },
        ],
      },
      orderBy: { displayName: "asc" },
      take,
      select: USER_SUMMARY_SELECT,
    });
    const blocked = await this.blocks.blockedEitherWayIds(
      viewerId,
      rows.map((r) => r.id),
    );
    return rows.filter((r) => !blocked.has(r.id));
  }

  private async describe(
    viewerId: string,
    friendIds: string[],
    rows: MemberRow[],
  ): Promise<MemberResponseDto[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [outgoing, incoming, mutuals] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: viewerId, followeeId: { in: ids } },
        select: { followeeId: true, status: true },
      }),
      this.prisma.follow.findMany({
        where: {
          followeeId: viewerId,
          followerId: { in: ids },
          status: "ACCEPTED",
        },
        select: { followerId: true, createdAt: true },
      }),
      this.mutuals(friendIds, ids),
    ]);
    const status = new Map(outgoing.map((f) => [f.followeeId, f.status]));
    const followedAt = new Map(
      incoming.map((f) => [f.followerId, f.createdAt]),
    );
    const friends = new Set(friendIds);

    return rows.map((row) => {
      const mutual = mutuals.get(row.id);
      return {
        ...toUserSummaryDto(row),
        following: status.get(row.id) === "ACCEPTED",
        requested: status.get(row.id) === "PENDING",
        isFriend: friends.has(row.id),
        followsYou: followedAt.has(row.id),
        followedYouAt: followedAt.get(row.id)?.toISOString() ?? null,
        mutualCount: mutual?.count ?? 0,
        mutualNames: mutual?.names.slice(0, MUTUAL_NAMES) ?? [],
      };
    });
  }

  /**
   * For each candidate, the viewer's friends who count the candidate as a
   * friend too, by the rule of `computeIsFriend`: the candidate follows them,
   * and they follow back unless their profile is private.
   */
  private async mutuals(
    friendIds: string[],
    candidateIds: string[],
  ): Promise<Map<string, Mutuals>> {
    const result = new Map<string, Mutuals>();
    if (friendIds.length === 0) return result;

    const [toFriends, fromFriends] = await Promise.all([
      this.prisma.follow.findMany({
        where: {
          followerId: { in: candidateIds },
          followeeId: { in: friendIds },
          status: "ACCEPTED",
        },
        select: {
          followerId: true,
          followeeId: true,
          followee: { select: { displayName: true, profileAccess: true } },
        },
      }),
      this.prisma.follow.findMany({
        where: {
          followerId: { in: friendIds },
          followeeId: { in: candidateIds },
          status: "ACCEPTED",
        },
        select: { followerId: true, followeeId: true },
      }),
    ]);
    const followedBack = new Set(
      fromFriends.map((f) => `${f.followerId}:${f.followeeId}`),
    );

    for (const edge of toFriends) {
      const counts =
        edge.followee.profileAccess === ProfileAccess.PRIVATE ||
        followedBack.has(`${edge.followeeId}:${edge.followerId}`);
      if (!counts) continue;
      const entry = result.get(edge.followerId) ?? { count: 0, names: [] };
      entry.count += 1;
      entry.names.push(edge.followee.displayName);
      result.set(edge.followerId, entry);
    }

    for (const entry of result.values()) {
      entry.names.sort((a, b) => a.localeCompare(b));
    }

    return result;
  }
}
