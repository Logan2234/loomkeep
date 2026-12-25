import {
  type Domain,
  ProfileAccess,
  ProfilePreviewAudience,
  VisibilityFacet,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  instanceSetting,
  isHostedConfig,
} from "../instance-settings/instance-settings.store";
import { PrismaService } from "../prisma/prisma.service";
import { SOCIAL_DOMAINS } from "../social/social.constants";
import {
  previewRelation,
  VisibilityService,
} from "../social/visibility.service";
import {
  type ProfileVisibility,
  resolveFacet,
  resolveOwnVisibility,
  resolveProfileVisibility,
  resolveReviewVisibility,
  type ViewerRelation,
} from "../social/visibility.util";
import type {
  AccountDataOverviewResponseDto,
  DomainReachDto,
  ItemReachDto,
  ProfileReach,
} from "./dto/account-data-overview-response.dto";

const PROFILE_REACH: Record<ProfileVisibility, ProfileReach> = {
  full: "FULL",
  locked: "IDENTITY",
  hidden: "NONE",
};

/**
 * Builds "What Loomkeep knows about me". Who reaches what is worked out with
 * the same rules as every other social read, for a member who isn't a friend
 * and for a friend, so the page can't promise more privacy than there is.
 */
@Injectable()
export class AccountDataOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly config: ConfigService,
  ) {}

  async overview(userId: string): Promise<AccountDataOverviewResponseDto> {
    const own = { userId };
    const withNote = { userId, notes: { not: null }, NOT: { notes: "" } };
    const owned = { userId, NOT: { ownershipStatus: "NONE" as const } };

    const [
      user,
      settings,
      libraryCounts,
      activityByDomain,
      reviewsByAudience,
      listsByAudience,
      comments,
      connections,
      messages,
      sessions,
      notes,
      ownership,
      goalsAndViews,
      notifications,
      security,
      listItemsAdded,
      transferredLists,
    ] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { profileAccess: true },
      }),
      this.visibility.getSettingsMap(userId),
      Promise.all([
        this.prisma.mediaEntry.count({ where: own }),
        this.prisma.gameEntry.count({ where: own }),
        this.prisma.bookEntry.count({ where: own }),
        this.prisma.musicEntry.count({ where: own }),
        this.prisma.podcastEntry.count({ where: own }),
      ]),
      this.prisma.activityEvent.groupBy({
        by: ["domain"],
        where: own,
        _count: { _all: true },
      }),
      this.prisma.review.groupBy({
        by: ["visibility"],
        where: own,
        _count: { _all: true },
      }),
      this.prisma.list.groupBy({
        by: ["visibility"],
        where: own,
        _count: { _all: true },
      }),
      this.prisma.comment.count({ where: { authorId: userId } }),
      this.prisma.follow.count({
        where: {
          status: "ACCEPTED",
          OR: [{ followerId: userId }, { followeeId: userId }],
        },
      }),
      this.prisma.message.count({ where: { authorId: userId } }),
      sum([
        this.prisma.gameSession.count({ where: { gameEntry: own } }),
        this.prisma.bookSession.count({ where: { bookEntry: own } }),
        this.prisma.sessionTimer.count({ where: own }),
      ]),
      sum([
        this.prisma.mediaEntry.count({ where: withNote }),
        this.prisma.gameEntry.count({ where: withNote }),
        this.prisma.bookEntry.count({ where: withNote }),
        this.prisma.musicEntry.count({ where: withNote }),
        this.prisma.podcastEntry.count({ where: withNote }),
      ]),
      sum([
        this.prisma.mediaEntry.count({ where: owned }),
        this.prisma.gameEntry.count({ where: owned }),
        this.prisma.bookEntry.count({ where: owned }),
        this.prisma.musicEntry.count({ where: owned }),
      ]),
      sum([
        this.prisma.readingGoal.count({ where: own }),
        this.prisma.savedView.count({ where: own }),
      ]),
      this.prisma.notification.count({ where: own }),
      sum([
        this.prisma.userDevice.count({ where: own }),
        this.prisma.apiKey.count({ where: own }),
        this.prisma.webauthnCredential.count({ where: own }),
      ]),
      // Items in the account's own solo lists go with those lists.
      this.prisma.listItem.count({
        where: {
          addedById: userId,
          NOT: { list: { userId, members: { none: {} } } },
        },
      }),
      this.prisma.list.count({ where: { userId, members: { some: {} } } }),
    ]);

    const access = user.profileAccess as ProfileAccess;
    const member = previewRelation(ProfilePreviewAudience.STRANGER, access);
    const friend = previewRelation(ProfilePreviewAudience.FRIEND, access);
    const [mediaCount, gameCount, bookCount, musicCount, podcastCount] =
      libraryCounts;
    const libraryCount: Record<string, number> = {
      MEDIA: mediaCount,
      GAMES: gameCount,
      BOOKS: bookCount,
      MUSIC: musicCount,
      PODCASTS: podcastCount,
    };

    const facetReach = (
      facet: VisibilityFacet,
      count: (domain: Domain) => number,
    ): DomainReachDto[] =>
      SOCIAL_DOMAINS.map((domain) => {
        const audience = this.visibility.audienceFor(settings, domain, facet);
        return {
          domain,
          count: count(domain),
          members: resolveFacet(access, audience, member),
          friends: resolveFacet(access, audience, friend),
        };
      });

    const itemReach = <V extends string>(
      groups: { visibility: V; _count: { _all: number } }[],
      sees: (visibility: V, relation: ViewerRelation) => boolean,
    ): ItemReachDto => {
      const reach = { total: 0, members: 0, friends: 0 };

      for (const { visibility, _count } of groups) {
        reach.total += _count._all;
        if (sees(visibility, member)) reach.members += _count._all;
        if (sees(visibility, friend)) reach.friends += _count._all;
      }

      return reach;
    };

    const profileFor = (relation: ViewerRelation) =>
      resolveProfileVisibility(access, relation);

    return {
      profileAccess: access,
      inactiveAccountDeletion:
        isHostedConfig(this.config) ||
        instanceSetting(this.config, "inactiveAccountDeletionEnabled"),
      shared: {
        profile: {
          members: PROFILE_REACH[profileFor(member)],
          friends: PROFILE_REACH[profileFor(friend)],
        },
        library: facetReach(
          VisibilityFacet.LIBRARY,
          (domain) => libraryCount[domain] ?? 0,
        ),
        activity: facetReach(
          VisibilityFacet.ACTIVITY,
          (domain) =>
            activityByDomain.find((group) => group.domain === domain)?._count
              ._all ?? 0,
        ),
        reviews: itemReach(reviewsByAudience, (visibility, relation) =>
          resolveReviewVisibility(visibility, access, relation),
        ),
        lists: itemReach(listsByAudience, (visibility, relation) =>
          resolveOwnVisibility(visibility, access, relation),
        ),
        comments,
        connections,
        connectionsMembers: profileFor(member) === "full",
        connectionsFriends: profileFor(friend) === "full",
        messages,
        pseudonymous: access === ProfileAccess.GHOST,
      },
      private: {
        sessions,
        notes,
        ownership,
        goalsAndViews,
        notifications,
        security,
      },
      leaving: {
        reviews: reviewsByAudience.reduce((n, g) => n + g._count._all, 0),
        comments,
        listItemsAdded,
        transferredLists,
      },
    };
  }
}

async function sum(counts: Promise<number>[]): Promise<number> {
  return (await Promise.all(counts)).reduce((a, b) => a + b, 0);
}
