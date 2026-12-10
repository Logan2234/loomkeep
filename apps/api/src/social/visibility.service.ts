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

    if (viewerId === target.id) {
      return {
        isSelf: true,
        following: false,
        requested: false,
        followsYou: false,
        isFriend: true,
        blocking: false,
        blockedByTarget: false,
        isAdmin: false,
      };
    }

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
    const isAdmin = viewer?.role === "ADMIN";

    const blocking = blocks.some((b) => b.blockerId === viewerId);
    const blockedByTarget = blocks.some((b) => b.blockerId === target.id);
    // A block in either direction collapses the relationship to nothing.
    if (blocking || blockedByTarget)
      return NO_RELATION(blocking, blockedByTarget, isAdmin);

    const following = outgoing?.status === "ACCEPTED";
    const requested = outgoing?.status === "PENDING";
    const followsYou = incoming?.status === "ACCEPTED";

    return {
      isSelf: false,
      following,
      requested,
      followsYou,
      isFriend: computeIsFriend(target.profileAccess, following, followsYou),
      blocking,
      blockedByTarget,
      isAdmin,
    };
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
