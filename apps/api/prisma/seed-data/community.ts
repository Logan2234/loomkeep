import { ActivityType, NotificationType } from "@loomkeep/shared/enums";
import {
  Domain,
  Emote,
  FollowStatus,
  ListKind,
  ListVisibility,
  ModerationLegalBasis,
  ModerationMeasure,
  PrismaClient,
  ReportCategory,
  ReportMotif,
  ReportStatus,
  ReportTargetType,
  ReviewVisibility,
  ReviewVoteValue,
  VisibilityAudience,
  VisibilityFacet,
  WorkTargetType,
} from "@prisma/client";
import type { Catalog, Work } from "./catalog";
import { daysAgo, daysFromNow, NOW } from "./helpers";
import type { Username, Users } from "./users";

const FRIENDSHIPS: [Username, Username][] = [
  ["logan", "alice"],
  ["logan", "david"],
  ["logan", "emma"],
  ["alice", "emma"],
  ["alice", "farid"],
  ["david", "hugo"],
  ["emma", "julie"],
];

const ONE_WAY: [Username, Username, FollowStatus?][] = [
  ["bob", "logan"],
  ["chloe", "alice"],
  ["farid", "logan"],
  ["julie", "logan"],
  ["hugo", "logan"],
  ["ines", "alice"],
  ["bob", "alice", FollowStatus.PENDING],
  ["karim", "logan", FollowStatus.PENDING],
  ["ines", "logan", FollowStatus.PENDING],
];

export async function seedSocialGraph(
  prisma: PrismaClient,
  users: Users,
): Promise<void> {
  const pairs: [Username, Username, FollowStatus?][] = [
    ...FRIENDSHIPS,
    ...FRIENDSHIPS.map(([a, b]): [Username, Username] => [b, a]),
    ...ONE_WAY,
  ];

  await prisma.follow.createMany({
    data: pairs.map(([follower, followee, status], i) => {
      const planned = daysAgo(1 + ((i * 11) % 150));
      // Never before both accounts existed.
      const earliest = Math.max(
        users[follower].createdAt.getTime(),
        users[followee].createdAt.getTime(),
      );
      return {
        followerId: users[follower].id,
        followeeId: users[followee].id,
        status: status ?? FollowStatus.ACCEPTED,
        createdAt: new Date(Math.max(planned.getTime(), earliest)),
      };
    }),
  });

  await prisma.block.create({
    data: { blockerId: users.alice.id, blockedId: users.bob.id },
  });

  // Overrides of the FRIENDS default
  await prisma.visibilitySetting.createMany({
    data: [
      {
        userId: users.alice.id,
        domain: Domain.MEDIA,
        facet: VisibilityFacet.LIBRARY,
        audience: VisibilityAudience.PUBLIC,
      },
      {
        userId: users.bob.id,
        domain: Domain.GAMES,
        facet: VisibilityFacet.ACTIVITY,
        audience: VisibilityAudience.NONE,
      },
    ],
  });
}

interface ReviewSpec {
  by: Username;
  work: Work;
  rating: number;
  text?: string;
  days: number;
  visibility?: ReviewVisibility;
  spoiler?: boolean;
  votes?: [Username, ReviewVoteValue?][];
}

const LONG_REVIEW =
  "Je l'ai relu après avoir vu l'adaptation, en craignant que la magie soit " +
  "partie. Au contraire : la construction du monde tient toujours, chaque " +
  "faction a ses raisons, et l'écologie d'Arrakis n'est jamais un simple " +
  "décor mais le moteur de toute l'intrigue. Les cent premières pages " +
  "demandent de la patience, entre le vocabulaire inventé et les intrigues " +
  "de cour, puis tout s'accélère. Paul reste un héros inconfortable, et " +
  "c'est ce qui rend la fin si forte.";

async function seedReviews(
  prisma: PrismaClient,
  users: Users,
  { media, games, books, albums }: Catalog,
) {
  const specs: ReviewSpec[] = [
    {
      by: "logan",
      work: media.inception,
      rating: 9.5,
      text: "Un classique, à revoir tous les ans.",
      days: 150,
      votes: [["alice"], ["david"], ["emma"]],
    },
    {
      by: "alice",
      work: media.attackOnTitan,
      rating: 10,
      text: "La meilleure conclusion d'animé que j'ai jamais vue.",
      days: 268,
      spoiler: true,
      votes: [["logan"], ["farid"]],
    },
    {
      by: "bob",
      work: games.eldenRing,
      rating: 6,
      text: "Trop punitif pour moi, mais objectivement bien fait.",
      days: 90,
      visibility: ReviewVisibility.FRIENDS,
    },
    {
      by: "logan",
      work: books.dune,
      rating: 9,
      text: LONG_REVIEW,
      days: 54,
      votes: [["alice"], ["emma"], ["farid"], ["david"], ["julie"]],
    },
    {
      by: "alice",
      work: books.dune,
      rating: 8.5,
      text: "Dense, exigeant, inoubliable.",
      days: 340,
      votes: [["logan"]],
    },
    {
      by: "david",
      work: games.eldenRing,
      rating: 9.5,
      text: "180 heures et je découvre encore des zones. Le meilleur monde ouvert que je connaisse.",
      days: 129,
      votes: [["logan"], ["hugo"]],
    },
    { by: "logan", work: games.eldenRing, rating: 9, days: 210 },
    {
      by: "farid",
      work: media.parasite,
      rating: 9.5,
      text: "Le basculement du milieu de film est une leçon de mise en scène.",
      days: 9,
      spoiler: true,
      votes: [["alice"], ["logan", ReviewVoteValue.DOWN]],
    },
    {
      by: "logan",
      work: media.parasite,
      rating: 9,
      text: "Impossible à classer, impossible à lâcher.",
      days: 20,
    },
    { by: "alice", work: media.parasite, rating: 8.5, days: 168 },
    {
      by: "alice",
      work: games.hollowKnight,
      rating: 9,
      text: "Une ambiance folle pour un jeu fait par une si petite équipe.",
      days: 179,
      votes: [["david"]],
    },
    {
      by: "emma",
      work: books.leftHand,
      rating: 9,
      text: "Un roman qui change la façon de regarder les autres.",
      days: 60,
      votes: [["alice"]],
    },
    { by: "alice", work: books.leftHand, rating: 9.5, days: 65 },
    {
      by: "logan",
      work: media.severance,
      rating: 9.5,
      text: "La direction artistique à elle seule vaut le détour.",
      days: 94,
    },
    {
      by: "alice",
      work: media.frieren,
      rating: 10,
      text: "Lent, doux, et pourtant chaque épisode compte.",
      days: 5,
      votes: [["logan"], ["emma"]],
    },
    {
      by: "emma",
      work: albums.kindOfBlue,
      rating: 10,
      text: "Se redécouvre à chaque écoute.",
      days: 39,
    },
    { by: "logan", work: albums.discovery, rating: 9, days: 158 },
    { by: "alice", work: albums.blonde, rating: 9, days: 25 },
    {
      by: "david",
      work: games.baldursGate,
      rating: 10,
      text: "Chaque choix a des conséquences, et on les paie cher.",
      days: 15,
    },
    { by: "chloe", work: media.interstellar, rating: 9, days: 198 },
  ];
  const reviews = [];

  for (const spec of specs) {
    const createdAt = daysAgo(spec.days, 21);
    const review = await prisma.review.create({
      data: {
        userId: users[spec.by].id,
        targetType: spec.work.targetType,
        targetId: spec.work.id,
        rating: spec.rating,
        text: spec.text,
        spoilerTag: spec.spoiler,
        visibility: spec.visibility ?? ReviewVisibility.PUBLIC,
        createdAt,
        votes: {
          create: (spec.votes ?? []).map(([voter, value]) => ({
            userId: users[voter].id,
            value: value ?? ReviewVoteValue.UP,
          })),
        },
      },
    });
    await prisma.activityEvent.create({
      data: {
        userId: users[spec.by].id,
        type: ActivityType.REVIEWED,
        domain: spec.work.domain,
        targetType: spec.work.targetType,
        targetId: spec.work.id,
        homeFeed: true,
        title: spec.work.title,
        imageUrl: spec.work.imageUrl,
        href: spec.work.href,
        data: { rating: spec.rating },
        sourceType: "Review",
        sourceId: review.id,
        createdAt,
      },
    });
    reviews.push(review);
  }

  await prisma.reviewRevision.create({
    data: {
      reviewId: reviews[0].id,
      rating: 9,
      text: "Excellent film.",
      createdAt: daysAgo(310),
    },
  });
}

async function seedComments(
  prisma: PrismaClient,
  users: Users,
  { media, games, books }: Catalog,
) {
  const comment = async (
    by: Username,
    target: { targetType: WorkTargetType; id: string },
    text: string,
    days: number,
    options: {
      parentId?: string;
      spoiler?: boolean;
      mention?: Username;
      reactions?: [Username, Emote][];
    } = {},
  ) => {
    const { mention } = options;

    return prisma.comment.create({
      data: {
        authorId: users[by].id,
        targetType: target.targetType,
        targetId: target.id,
        parentId: options.parentId,
        text,
        spoilerTag: options.spoiler,
        createdAt: daysAgo(days, 19),
        mentions: mention
          ? {
              create: {
                userId: users[mention].id,
                start: text.indexOf(`@${mention}`),
              },
            }
          : undefined,
        reactions: {
          create: (options.reactions ?? []).map(([user, emote]) => ({
            userId: users[user].id,
            emote,
          })),
        },
      },
    });
  };

  const bb = await comment(
    "logan",
    media.breakingBad,
    "La saison 2 monte encore d'un cran, j'adore.",
    40,
    {
      reactions: [
        ["alice", Emote.LIKE],
        ["chloe", Emote.LOVE],
      ],
    },
  );
  const spoilerReply = await comment(
    "alice",
    media.breakingBad,
    "Complètement d'accord, Gus arrive et tout change.",
    39,
    { parentId: bb.id, spoiler: true, reactions: [["logan", Emote.LAUGH]] },
  );
  await comment(
    "david",
    media.breakingBad,
    "@logan attends la fin de la saison 4, tu ne vas pas t'en remettre.",
    12,
    { parentId: bb.id, mention: "logan" },
  );

  const dune = await comment(
    "emma",
    books.dune,
    "Vous conseillez de continuer avec Le Messie de Dune juste après ?",
    30,
    { reactions: [["logan", Emote.LIKE]] },
  );
  await comment(
    "logan",
    books.dune,
    "Oui, @emma, il est court et il répond à la fin du premier.",
    29,
    { parentId: dune.id, mention: "emma" },
  );
  await comment(
    "alice",
    books.dune,
    "Je dirais plutôt de laisser reposer un peu avant.",
    28,
    { parentId: dune.id },
  );

  await comment(
    "farid",
    media.parasite,
    "Qui d'autre a revu la première heure en cherchant les indices ?",
    8,
    {
      reactions: [
        ["alice", Emote.WOW],
        ["logan", Emote.LIKE],
      ],
    },
  );
  await comment(
    "david",
    games.eldenRing,
    "Conseil : explorez le sud avant d'affronter le premier gros boss.",
    100,
    {
      reactions: [
        ["logan", Emote.LIKE],
        ["hugo", Emote.LIKE],
      ],
    },
  );
  await comment("alice", media.frieren, "Ce dernier épisode m'a cueillie.", 2, {
    reactions: [["emma", Emote.SAD]],
  });

  const episode = media.severance.seasons[0].episodes[0];
  const episodeTarget = {
    targetType: WorkTargetType.EPISODE,
    id: episode.id,
  };
  await comment(
    "logan",
    episodeTarget,
    "Quel pilote. Ce générique donne le ton immédiatement.",
    120,
    { reactions: [["alice", Emote.LOVE]] },
  );

  // A comment later taken down by admin action (see the moderation decision).
  const removed = await prisma.comment.create({
    data: {
      targetType: WorkTargetType.MEDIA,
      targetId: media.inception.id,
      authorId: users.bob.id,
      text: "[supprimé]",
      createdAt: daysAgo(46),
      deletedAt: daysAgo(43),
      deletedByAdmin: true,
    },
  });

  await prisma.commentThreadRead.createMany({
    data: [
      {
        userId: users.logan.id,
        targetType: books.dune.targetType,
        targetId: books.dune.id,
        lastReadAt: daysAgo(29, 20),
        pinnedAt: daysAgo(29),
      },
      {
        userId: users.logan.id,
        targetType: media.breakingBad.targetType,
        targetId: media.breakingBad.id,
        lastReadAt: daysAgo(20),
      },
      {
        userId: users.alice.id,
        targetType: media.parasite.targetType,
        targetId: media.parasite.id,
        mutedAt: daysAgo(7),
      },
    ],
  });

  return { bb, spoilerReply, removed };
}

async function seedLists(
  prisma: PrismaClient,
  users: Users,
  { media, games, books, albums }: Catalog,
) {
  interface ListSpec {
    by: Username;
    title: string;
    days: number;
    kind?: ListKind;
    visibility?: ListVisibility;
    description?: string;
    members?: Username[];
    works: Work[];
    note?: string;
  }

  // Alice's first list stays her oldest: web-audit opens it by creation date.
  const specs: ListSpec[] = [
    {
      by: "alice",
      title: "Mes films préférés",
      description: "Le classement qui ne changera jamais (vraiment).",
      days: 300,
      kind: ListKind.RANKED,
      members: ["logan"],
      works: [
        media.spiritedAway,
        media.inception,
        media.parasite,
        media.yourName,
        media.interstellar,
      ],
      note: "Indétrônable.",
    },
    {
      by: "alice",
      title: "Jeux indés à faire découvrir",
      days: 140,
      visibility: ListVisibility.FRIENDS,
      works: [
        games.hades,
        games.hollowKnight,
        games.celeste,
        games.outerWilds,
        games.stardew,
        games.balatro,
      ],
    },
    {
      by: "logan",
      title: "À jouer un jour",
      days: 220,
      visibility: ListVisibility.PRIVATE,
      works: [games.hades, games.outerWilds, games.zelda],
    },
    {
      by: "logan",
      title: "Soirée ciné entre amis",
      description: "Chacun ajoute ses idées.",
      days: 60,
      members: ["alice", "david"],
      works: [
        media.madMax,
        media.grandBudapest,
        media.pulpFiction,
        media.getOut,
      ],
    },
    {
      by: "logan",
      title: "Science-fiction essentielle",
      days: 33,
      kind: ListKind.RANKED,
      works: [
        books.dune,
        media.interstellar,
        books.hailMary,
        media.severance,
        books.fondation,
      ],
    },
    {
      by: "emma",
      title: "Albums pour lire",
      days: 25,
      works: [albums.kindOfBlue, albums.moonSafari, albums.inRainbows],
    },
    {
      by: "farid",
      title: "Frissons d'octobre",
      days: 45,
      works: [media.halloween, media.getOut, media.oldboy],
    },
  ];
  const lists = [];

  for (const spec of specs) {
    const createdAt = daysAgo(spec.days);
    const members = spec.members ?? [];
    const list = await prisma.list.create({
      data: {
        userId: users[spec.by].id,
        title: spec.title,
        description: spec.description,
        kind: spec.kind ?? ListKind.COLLECTION,
        visibility: spec.visibility ?? ListVisibility.PUBLIC,
        createdAt,
        members: {
          create: members.map((member) => ({ userId: users[member].id })),
        },
        items: {
          create: spec.works.map((work, position) => ({
            targetType: work.targetType,
            targetId: work.id,
            position,
            addedById:
              users[members.length && position % 2 ? members[0] : spec.by].id,
            addedAt: daysAgo(Math.max(1, spec.days - position * 3)),
            note: position === 0 ? spec.note : undefined,
          })),
        },
      },
    });

    if (spec.visibility !== ListVisibility.PRIVATE) {
      await prisma.activityEvent.create({
        data: {
          userId: users[spec.by].id,
          type: ActivityType.LIST_CREATED,
          domain: "LISTS",
          targetType: "LIST",
          targetId: list.id,
          title: list.title,
          href: `/app/lists/${list.id}`,
          createdAt,
        },
      });
    }

    lists.push(list);
  }

  await prisma.listNotificationMute.create({
    data: { listId: lists[3].id, userId: users.david.id },
  });

  return lists;
}

async function seedModeration(
  prisma: PrismaClient,
  users: Users,
  comments: { spoilerReply: { id: string }; removed: { id: string } },
) {
  const { removed, spoilerReply } = comments;
  const report = await prisma.report.create({
    data: {
      targetType: ReportTargetType.COMMENT,
      targetId: removed.id,
      reporterId: users.alice.id,
      category: ReportCategory.HARASSMENT,
      motif: ReportMotif.HARASSMENT_INSULTS,
      reason: "Commentaire insultant envers d'autres membres.",
      status: ReportStatus.RESOLVED,
      // Pinned rather than left to now(): the admin dashboard derives its
      // median handling time from resolvedAt - createdAt, which went
      // negative when only resolvedAt was seeded.
      createdAt: daysAgo(45, 9),
      resolvedAt: daysAgo(43),
      resolvedById: users.logan.id,
    },
  });
  await prisma.moderationDecision.create({
    data: {
      measure: ModerationMeasure.COMMENT_REMOVED,
      targetType: ReportTargetType.COMMENT,
      targetId: removed.id,
      subjectUserId: users.bob.id,
      subjectEmail: users.bob.email,
      subjectUsername: users.bob.username,
      legalBasis: ModerationLegalBasis.TOS_BREACH,
      reasonCategory: ReportCategory.HARASSMENT,
      reasonMotif: ReportMotif.HARASSMENT_INSULTS,
      reasonText:
        "Propos insultants envers un autre membre, en violation des règles de conduite.",
      tosClause: "§7 — Règles de conduite",
      contentSnapshot: "Contenu original du commentaire avant suppression.",
      decidedById: users.logan.id,
      reportId: report.id,
      decidedAt: daysAgo(43),
    },
  });
  await prisma.report.create({
    data: {
      targetType: ReportTargetType.COMMENT,
      targetId: spoilerReply.id,
      reporterId: users.bob.id,
      category: ReportCategory.SPOILER,
      motif: ReportMotif.SPOILER_UNTAGGED,
      reason: "Spoiler non tagué sur la saison 2.",
      status: ReportStatus.PENDING,
      createdAt: daysAgo(3, 18),
    },
  });
}

async function seedNotifications(
  prisma: PrismaClient,
  users: Users,
  catalog: Catalog,
  listId: string,
  replyId: string,
) {
  const actor = (username: Username) => ({
    actorUsername: users[username].username,
    actorDisplayName: users[username].displayName,
  });
  const follow = (to: Username, from: Username, days: number) => ({
    userId: users[to].id,
    type: NotificationType.FOLLOW,
    title: `${users[from].displayName} vous suit désormais`,
    url: `/app/u/${from}`,
    dedupeKey: `follow:${users[from].id}`,
    actorId: users[from].id,
    data: actor(from),
    createdAt: daysAgo(days),
  });
  const show = catalog.media.airing1;
  const lastAired = show.seasons
    .flatMap((season) => season.episodes)
    .filter((episode) => episode.airDate && episode.airDate <= NOW)
    .at(-1)!;

  await prisma.notification.createMany({
    data: [
      follow("logan", "alice", 100),
      follow("logan", "julie", 14),
      follow("logan", "hugo", 2),
      follow("alice", "ines", 4),
      {
        userId: users.logan.id,
        type: NotificationType.COMMENT_REPLY,
        title: "Alice a répondu à votre commentaire",
        url: catalog.media.breakingBad.href,
        dedupeKey: `reply:${replyId}`,
        actorId: users.alice.id,
        data: actor("alice"),
        createdAt: daysAgo(39),
      },
      {
        userId: users.logan.id,
        type: NotificationType.NEW_EPISODE,
        title: show.title,
        url: show.href,
        dedupeKey: `episode:${lastAired.id}`,
        data: { airDate: lastAired.airDate!.toISOString() },
        createdAt: daysAgo(1),
      },
      {
        userId: users.alice.id,
        type: NotificationType.LIST_MEMBER_ADDED,
        title: users.logan.displayName,
        body: "vous a ajouté à « Soirée ciné entre amis »",
        url: `/app/lists/${listId}`,
        dedupeKey: `list-member:${listId}`,
        actorId: users.logan.id,
        data: { ...actor("logan"), listTitle: "Soirée ciné entre amis" },
        createdAt: daysAgo(60),
      },
      {
        userId: users.bob.id,
        type: NotificationType.MODERATION_ACTION,
        title: "Une décision de modération vous concerne",
        data: {},
        createdAt: daysAgo(43),
      },
    ],
  });

  await prisma.pushSubscription.create({
    data: {
      userId: users.logan.id,
      endpoint: "https://fcm.googleapis.com/fcm/send/seed-endpoint-logan",
      p256dh: "seed-p256dh-key",
      auth: "seed-auth-secret",
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128",
      createdAt: daysFromNow(-60),
    },
  });
}

export async function seedCommunity(
  prisma: PrismaClient,
  users: Users,
  catalog: Catalog,
) {
  await seedSocialGraph(prisma, users);
  await seedReviews(prisma, users, catalog);
  const comments = await seedComments(prisma, users, catalog);
  const lists = await seedLists(prisma, users, catalog);
  await seedModeration(prisma, users, comments);
  await seedNotifications(
    prisma,
    users,
    catalog,
    lists[3].id,
    comments.spoilerReply.id,
  );

  return { lists };
}
