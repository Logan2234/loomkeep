import {
  ProfileAccess,
  ProfilePreviewAudience,
  VisibilityAudience,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { makeOwnedListsPrivate } from "../lists/list.writer";
import { PrismaService } from "../prisma/prisma.service";
import { saveDiscoverable, saveProfileAccess } from "../users/user.writer";
import type { GhostSwitchImpactResponseDto } from "./dto/ghost-switch-impact-response.dto";
import type { UpdateVisibilitySettingsBody } from "./dto/update-visibility.dto";
import type { VisibilitySettingItemResponseDto } from "./dto/visibility-setting-item-response.dto";
import type { VisibilitySettingsResponseDto } from "./dto/visibility-settings-response.dto";
import { SOCIAL_DOMAINS, SOCIAL_FACETS } from "./social.constants";
import { VisibilityService } from "./visibility.service";

@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
  ) {}

  /** The full privacy config: profile access + every domain × facet audience. */
  async getSettings(userId: string): Promise<VisibilitySettingsResponseDto> {
    const [user, map] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          profileAccess: true,
          discoverable: true,
          enabledDomains: true,
        },
      }),
      this.visibility.getSettingsMap(userId),
    ]);

    const settings: VisibilitySettingItemResponseDto[] = [];

    for (const domain of SOCIAL_DOMAINS) {
      for (const facet of SOCIAL_FACETS) {
        settings.push({
          domain,
          facet,
          audience: this.visibility.audienceFor(map, domain, facet),
        });
      }
    }

    const profileAccess = user.profileAccess as ProfileAccess;
    const shownDomains = new Set(user.enabledDomains);
    const friendsOnlyFacet = settings.some(
      (s) =>
        shownDomains.has(s.domain) && s.audience === VisibilityAudience.FRIENDS,
    );

    return {
      profileAccess,
      discoverable: user.discoverable,
      settings,
      previewAudiences: await this.previewAudiences(
        userId,
        profileAccess,
        friendsOnlyFacet,
      ),
    };
  }

  /**
   * The audiences whose view of the profile differs. A follower who isn't a
   * friend sees what a stranger sees, so they never get a view of their own;
   * on a public profile a friend only sees more once something is kept for
   * friends.
   */
  private async previewAudiences(
    userId: string,
    access: ProfileAccess,
    friendsOnlyFacet: boolean,
  ): Promise<ProfilePreviewAudience[]> {
    const { STRANGER, FRIEND } = ProfilePreviewAudience;
    if (access === ProfileAccess.GHOST) return [];

    if (access === ProfileAccess.PRIVATE || friendsOnlyFacet) {
      return [STRANGER, FRIEND];
    }

    const [friendsLists, friendsReviews] = await Promise.all([
      this.prisma.list.count({
        where: { userId, visibility: VisibilityAudience.FRIENDS },
      }),
      this.prisma.review.count({
        where: { userId, visibility: VisibilityAudience.FRIENDS },
      }),
    ]);
    return friendsLists + friendsReviews > 0 ? [STRANGER, FRIEND] : [STRANGER];
  }

  /**
   * Live counts of what switching to Figurant would immediately clean up —
   * shown to the user in a confirmation modal before they commit to it.
   */
  async previewGhostSwitch(
    userId: string,
  ): Promise<GhostSwitchImpactResponseDto> {
    const [followersToRemove, outgoingFollowsToCancel, listsToDowngrade] =
      await Promise.all([
        this.prisma.follow.count({ where: { followeeId: userId } }),
        this.prisma.follow.count({
          where: {
            followerId: userId,
            followee: { profileAccess: { not: ProfileAccess.PUBLIC } },
          },
        }),
        this.prisma.list.count({
          where: { userId, visibility: { not: "PRIVATE" } },
        }),
      ]);

    return { followersToRemove, outgoingFollowsToCancel, listsToDowngrade };
  }

  async updateSettings(
    userId: string,
    dto: UpdateVisibilitySettingsBody,
  ): Promise<VisibilitySettingsResponseDto> {
    const ops: Prisma.PrismaPromise<unknown>[] = [];

    if (dto.profileAccess) {
      ops.push(saveProfileAccess(this.prisma, userId, dto.profileAccess));
    }

    if (dto.discoverable !== undefined) {
      ops.push(saveDiscoverable(this.prisma, userId, dto.discoverable));
    }

    // Applying the Figurant matrix immediately: they can't be followed, and
    // can't have shared lists — clean up what already contradicts that.
    if (dto.profileAccess === ProfileAccess.GHOST) {
      ops.push(
        this.prisma.follow.deleteMany({ where: { followeeId: userId } }),
        this.prisma.follow.deleteMany({
          where: {
            followerId: userId,
            followee: { profileAccess: { not: ProfileAccess.PUBLIC } },
          },
        }),
        makeOwnedListsPrivate(this.prisma, userId),
      );
    }

    for (const cell of dto.settings ?? []) {
      ops.push(
        this.prisma.visibilitySetting.upsert({
          where: {
            userId_domain_facet: {
              userId,
              domain: cell.domain,
              facet: cell.facet,
            },
          },
          update: { audience: cell.audience },
          create: {
            userId,
            domain: cell.domain,
            facet: cell.facet,
            audience: cell.audience,
          },
        }),
      );
    }

    if (ops.length > 0) await this.prisma.$transaction(ops);
    return this.getSettings(userId);
  }
}
