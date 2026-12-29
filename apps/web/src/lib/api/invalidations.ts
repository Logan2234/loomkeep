import type { QueryKey } from "@tanstack/svelte-query";
import { keys } from "./keys";

declare const invalidationBrand: unique symbol;

/**
 * What a mutation touched, as the query keys to refetch once it settles.
 * Only built here: `createApiMutation`'s `invalidates` takes nothing else,
 * so what changes with an entity is written once, not at each call site.
 */
export type Invalidation = readonly QueryKey[] & {
  readonly [invalidationBrand]: true;
};

const of = (...queryKeys: QueryKey[]): Invalidation =>
  queryKeys as unknown as Invalidation;

/**
 * Every screen showing the library, whichever domain changed: only the ones
 * mounted refetch now, the others when next opened.
 */
const libraryScreens = (): QueryKey[] => [
  // The media library's own queries and "already tracked" flags included.
  keys.library.all(),
  keys.home.all(),
  keys.stats.all(),
  keys.calendar.upcoming(),
  keys.savedViews.contents(),
  keys.books.readingAll(),
  keys.books.readingGoals(),
  keys.books.allSagas(),
  keys.books.tracked(),
  keys.games.playingAll(),
  keys.games.allSagas(),
  keys.games.platforms(),
  keys.games.tracked(),
  keys.music.toListenAll(),
  keys.music.tracked(),
  keys.podcasts.toListen(),
  keys.podcasts.tracked(),
];

export const invalidate = {
  /** Combines several entities a mutation touched. */
  all: (...touched: Invalidation[]): Invalidation =>
    of(...touched.flatMap((keysOf) => [...keysOf])),
  /**
   * The screen's own queries, whose key it holds: its detail page, a saga
   * block, a filtered admin table. Not for an entity other screens show.
   */
  shown: (...queryKeys: QueryKey[]) => of(...queryKeys),

  // Library
  /**
   * A work tracked, changed or removed: its page, and every screen showing
   * the library (lists, counts, home widgets, stats, calendar).
   */
  libraryEntry: (detailKey: QueryKey) => of(detailKey, ...libraryScreens()),
  /** The same with no page of the work open: from a search, a widget, a bulk action. */
  library: () => of(...libraryScreens()),
  /** A release reminder on a work: its page and the calendar. */
  releaseReminder: (detailKey: QueryKey) =>
    of(detailKey, keys.calendar.upcoming()),
  /** Works added from the search: its results carry the statuses too. */
  searchResults: () => of(keys.search.all(), ...libraryScreens()),
  /** An import that wrote to the library: the lists it brought come along. */
  imported: () => of(...libraryScreens(), keys.lists.all()),
  savedViews: () => of(keys.savedViews.all()),
  /**
   * A starter deck card answered (UX-09): every screen showing the library,
   * the "already tracked" flags and the first steps it may tick.
   */
  starterAnswer: () => of(...libraryScreens(), keys.gamification.onboarding()),
  /**
   * The user's streaming services or their country changed: the library's
   * "On my services" filter and the subscriptions bilan, both read on the
   * server from the saved choice.
   */
  streamingServices: () =>
    of(keys.library.all(), keys.ee.subscriptions(), keys.catalog.discover()),
  /** A work saved from a shared link: its domain, the library, every list. */
  quickAdd: (domainKey: QueryKey) =>
    of(domainKey, ...libraryScreens(), keys.lists.all()),
  /**
   * A reading or play session, which can finish the work: the entry, every
   * screen showing the library, the feed, the XP bar.
   */
  session: (
    entryKey: QueryKey,
    detailKey: QueryKey,
    { progression = true } = {},
  ) =>
    of(
      entryKey,
      detailKey,
      ...libraryScreens(),
      ...(progression ? [keys.gamification.progression()] : []),
      keys.feed.all(),
    ),
  sessionTimer: () => of(keys.sessionTimer.current()),
  /** The add-ons a player ticked on a game's page. */
  gameAddons: (entryId: string) => of(keys.games.addons(entryId)),

  // Lists
  lists: () => of(keys.lists.editable()),
  /** Several works added to a list at once: every list on screen. */
  allLists: () => of(keys.lists.all()),
  /** A work added to or taken off lists: the lists and its membership. */
  listMembership: (membershipKey: QueryKey) =>
    of(keys.lists.editable(), membershipKey),
  list: (listId: string) => of(keys.lists.detail(listId)),
  listMembers: (listId: string) =>
    of(
      keys.lists.members(listId),
      keys.lists.memberCandidates(listId),
      keys.lists.detail(listId),
    ),

  // Chat
  chatConversations: () => of(keys.chat.conversations()),
  /** The inbox and its unread badge. */
  chatInbox: () => of(keys.chat.conversations(), keys.chat.unread()),
  chatConversation: (id: string) =>
    of(
      keys.chat.conversation(id),
      keys.chat.conversations(),
      keys.chat.unread(),
    ),
  chatPins: (conversationId: string) => of(keys.chat.pins(conversationId)),
  chatWorkThreads: () => of(keys.chat.workThreads()),
  chatWorkThread: (targetType: string, targetId: string) =>
    of(
      keys.chat.workThread(targetType, targetId),
      keys.chat.workThreads(),
      keys.chat.unread(),
    ),

  // Social, profile, reviews
  personalInvitation: () => of(keys.social.invitation()),
  blockedUsers: () => of(keys.social.blockedUsers()),
  profile: (username: string) => of(keys.profile.detail(username)),
  /** A follow or a block changes who the member search and suggestions show, and how. */
  members: () => of(keys.social.members()),
  myReviews: () => of(keys.profile.myReviews()),
  /** The viewer's own review counts in a work's review summary. */
  reviewSummary: (targetType: string, targetId: string) =>
    of(keys.reviews.summary(targetType, targetId)),
  /** Every list an activity shows in: the feed, the home widget, profiles. */
  activityReactions: () => of(keys.feed.all(), keys.profile.allActivity()),

  // Gamification
  /** An achievement put on the profile, or taken off it. */
  achievements: (username: string) =>
    of(keys.gamification.achievements(), keys.profile.detail(username)),
  /** What an activity earns: the XP, and the streak on the profile. */
  earnings: (username: string) =>
    of(keys.gamification.progression(), keys.profile.detail(username)),
  onboarding: () => of(keys.gamification.onboarding()),

  // Account
  apiKeys: () => of(keys.apiKeys.all()),
  sessions: () => of(keys.sessions.all()),
  pushDevices: () => of(keys.notifications.pushDevices()),

  // Admin
  adminBackups: () => of(keys.admin.backups()),
  adminInvitations: () => of(keys.admin.invitations()),
  adminJobs: () => of(keys.admin.jobs()),
  adminInstanceSettings: () => of(keys.admin.instanceSettings()),
  adminSurvey: () => of(keys.admin.survey()),
  announcement: () => of(keys.announcement()),
  adminPush: (email?: string) =>
    of(
      ...(email === undefined ? [] : [keys.admin.pushDevices(email)]),
      keys.admin.pushSummary(),
    ),
  /** A report moderated: the queue, the decided ones, their summary and pending badge. */
  adminReports: () =>
    of(
      keys.admin.allReports(),
      keys.admin.reportsSummary(),
      keys.admin.reportsPendingCount(),
    ),
  adminUsers: () => of(keys.admin.allUsers()),
  adminUser: (userId: string) =>
    of(keys.admin.user(userId), keys.admin.allUsers()),
  adminUserSessions: (userId: string) => of(keys.admin.userSessions(userId)),
};
