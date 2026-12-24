import {
  type Domain,
  type ProfileAccess,
  ProfilePreviewAudience,
  type VisibilityAudience,
  type VisibilityFacet,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { currentRequest } from "../common/request-context";
import { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "./block.service";
import type { RelationshipResponseDto } from "./dto/relationship-response.dto";
import {
  computeIsFriend,
  DEFAULT_FACET_AUDIENCE,
  type ViewerRelation,
} from "./visibility.util";

const NO_RELATION = (
  blocking: boolean,
  blockedByTarget: boolean,
  isAdmin: boolean,
): ViewerRelation => ({
  isSelf: false,
  following: false,
  requested: false,
  followsYou: false,
  isFriend: false,
  blocking,
  blockedByTarget,
  isAdmin,
});

const SELF_RELATION: ViewerRelation = {
  isSelf: true,
  following: false,
  requested: false,
  followsYou: false,
  isFriend: true,
  blocking: false,
  blockedByTarget: false,
  isAdmin: false,
};

/** The viewer's relationship to another user, from the rows that decide it. */
function relationFrom(
  viewerId: string,
  target: { id: string; profileAccess: ProfileAccess },
  rows: {
    outgoing?: string;
    incoming?: string;
    blocks: { blockerId: string }[];
    isAdmin: boolean;
  },
): ViewerRelation {
  const blocking = rows.blocks.some((b) => b.blockerId === viewerId);
  const blockedByTarget = rows.blocks.some((b) => b.blockerId === target.id);
  // A block in either direction collapses the relationship to nothing.
  if (blocking || blockedByTarget)
    return NO_RELATION(blocking, blockedByTarget, rows.isAdmin);

  const following = rows.outgoing === "ACCEPTED";
  const requested = rows.outgoing === "PENDING";
  const followsYou = rows.incoming === "ACCEPTED";

  return {
    isSelf: false,
    following,
    requested,
    followsYou,
    isFriend: computeIsFriend(target.profileAccess, following, followsYou),
    blocking,
    blockedByTarget,
    isAdmin: rows.isAdmin,
  };
}

/**
 * The owner of a profile seen as `audience` sees it: a stranger, or a friend
 * (mutual follow on a public profile, approved follower on a private one).
 */
export function previewRelation(
  audience: ProfilePreviewAudience,
  access: ProfileAccess,
): ViewerRelation {
  const asFriend = audience === ProfilePreviewAudience.FRIEND;
  return {
    ...NO_RELATION(false, false, false),
    following: asFriend,
    followsYou: asFriend,
    isFriend: computeIsFriend(access, asFriend, asFriend),
    preview: audience,
  };
}

/**
 * Central authority for cross-user reads (the first such path in the app).
 * Every social read of another user's data must resolve visibility through
 * this service — see visibility.util.ts for the pure rules.
 */
@Injectable()
export class VisibilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlockService,
  ) {}

  async getRelation(
    viewerId: string,
    target: { id: string; profileAccess: ProfileAccess },
  ): Promise<ViewerRelation> {
    // A preview request reads the owner's profile as `preview` sees it. The
    // previewed visitor's own ties to third parties (the owner of a list they
    // co-edit, say) are unknown, so those read as a stranger's.
    const preview = currentRequest()?.profilePreview;

    if (preview) {
      return viewerId === target.id
        ? previewRelation(preview, target.profileAccess)
        : NO_RELATION(false, false, false);
    }

    if (viewerId === target.id) return SELF_RELATION;

    const [outgoing, incoming, blocks, viewer] = await Promise.all([
      this.prisma.follow.findUnique({
        where: {
          followerId_followeeId: {
            followerId: viewerId,
            followeeId: target.id,
          },
        },
      }),
      this.prisma.follow.findUnique({
        where: {
          followerId_followeeId: {
            followerId: target.id,
            followeeId: viewerId,
          },
        },
      }),
      this.blocks.findBlocksBetween(viewerId, target.id),
      this.prisma.user.findUnique({
        where: { id: viewerId },
        select: { role: true },
      }),
    ]);
    return relationFrom(viewerId, target, {
      outgoing: outgoing?.status,
      incoming: incoming?.status,
      blocks,
      isAdmin: viewer?.role === "ADMIN",
    });
  }

  /**
   * `getRelation` for many targets in four queries, whatever their number:
   * a list of others' content (a work's reviews) asks once instead of once
   * per author.
   */
  async getRelations(
    viewerId: string,
    targets: { id: string; profileAccess: ProfileAccess }[],
  ): Promise<Map<string, ViewerRelation>> {
    const unique = [...new Map(targets.map((t) => [t.id, t])).values()];
    const result = new Map<string, ViewerRelation>();
    const preview = currentRequest()?.profilePreview;
    const others: typeof unique = [];

    for (const target of unique) {
      if (preview) {
        result.set(
          target.id,
          viewerId === target.id
            ? previewRelation(preview, target.profileAccess)
            : NO_RELATION(false, false, false),
        );
      } else if (viewerId === target.id) {
        result.set(target.id, SELF_RELATION);
      } else {
        others.push(target);
      }
    }

    if (others.length === 0) return result;

    const ids = others.map((t) => t.id);
    const [outgoing, incoming, blocks, viewer] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: viewerId, followeeId: { in: ids } },
        select: { followeeId: true, status: true },
      }),
      this.prisma.follow.findMany({
        where: { followerId: { in: ids }, followeeId: viewerId },
        select: { followerId: true, status: true },
      }),
      this.blocks.findBlocksWith(viewerId, ids),
      this.prisma.user.findUnique({
        where: { id: viewerId },
        select: { role: true },
      }),
    ]);
    const outgoingBy = new Map(outgoing.map((f) => [f.followeeId, f.status]));
    const incomingBy = new Map(incoming.map((f) => [f.followerId, f.status]));

    for (const target of others) {
      result.set(
        target.id,
        relationFrom(viewerId, target, {
          outgoing: outgoingBy.get(target.id),
          incoming: incomingBy.get(target.id),
          blocks: blocks.filter(
            (b) => b.blockerId === target.id || b.blockedId === target.id,
          ),
          isAdmin: viewer?.role === "ADMIN",
        }),
      );
    }

    return result;
  }

  toRelationshipDto(relation: ViewerRelation): RelationshipResponseDto {
    // Content is filtered as the previewed audience, but the page still
    // belongs to its owner: no follow, message or report actions on it. The
    // friend badge still shows as the previewed audience would see it.
    if (relation.preview) {
      return {
        isSelf: true,
        following: false,
        requested: false,
        followsYou: false,
        isFriend: relation.isFriend,
        blocking: false,
      };
    }

    return {
      isSelf: relation.isSelf,
      following: relation.following,
      requested: relation.requested,
      followsYou: relation.followsYou,
      isFriend: relation.isFriend,
      blocking: relation.blocking,
    };
  }

  /** Loads a user's stored visibility settings, keyed `${domain}:${facet}`. */
  async getSettingsMap(
    userId: string,
  ): Promise<Map<string, VisibilityAudience>> {
    const rows = await this.prisma.visibilitySetting.findMany({
      where: { userId },
    });
    const map = new Map<string, VisibilityAudience>();

    for (const row of rows) {
      map.set(`${row.domain}:${row.facet}`, row.audience as VisibilityAudience);
    }

    return map;
  }

  /** The audience set for a facet, or the coded default when unset. */
  audienceFor(
    settings: Map<string, VisibilityAudience>,
    domain: Domain,
    facet: VisibilityFacet,
  ): VisibilityAudience {
    return settings.get(`${domain}:${facet}`) ?? DEFAULT_FACET_AUDIENCE;
  }
}
