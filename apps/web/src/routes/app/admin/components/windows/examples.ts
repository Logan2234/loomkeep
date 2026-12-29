import { createRawSnippet, type Component } from "svelte";
import type { Answers } from "./sandbox";

/** A window of the app, opened from the catalog with made-up data. */
export interface WindowExample {
  /** From `src/`, as the test that keeps the list complete names it. */
  path: string;
  props?: Record<string, unknown>;
  answers?: Answers;
  /** It is its own button: pressed as soon as it shows. */
  press?: boolean;
  /** It has no way out but its answer: refused here, that answer closes it. */
  blocking?: boolean;
  /** Only shown on a phone, or only on a computer. */
  only?: "phone" | "computer";
}

const nothing = () => {};

const POSTER = (n: number, hue: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 200 300"><rect width="200" height="300" fill="hsl(${hue} 45% 32%)"/><text x="100" y="170" font-family="sans-serif" font-size="70" font-weight="700" fill="#fff8" text-anchor="middle">${n}</text></svg>`,
  )}`;
const COVERS = [POSTER(1, 210), POSTER(2, 20), POSTER(3, 285), POSTER(4, 150)];
const WHEN = "2026-12-20T18:00:00.000Z";

const member = (id: string, displayName: string) => ({
  id,
  username: displayName.toLowerCase().split(" ")[0],
  displayName,
  profileAccess: "PUBLIC",
  avatarUrl: null,
  xp: 1200,
});
const ALICE = member("u1", "Alice Martin");
const DAVID = member("u2", "David Nguyen");
const EMMA = member("u3", "Emma Leroy");
const HUGO = member("u4", "Hugo Bernard");
const FRIENDS: Answers = [
  [
    /^\/social\/(friends|followers|following|members)/,
    page([ALICE, DAVID, EMMA]),
  ],
  [/^\/chat\/friends/, [ALICE, DAVID, EMMA]],
];

function page(items: unknown[]) {
  return { items, total: items.length, hasMore: false, next: null };
}

const WORK = {
  kind: "WORK",
  domain: "BOOKS",
  source: "openlibrary",
  sourceId: "OL893414W",
  targetType: "BOOK",
  targetId: "w1",
  title: "Dune",
  imageUrl: COVERS[1],
  href: "/app/books/OL893414W",
  year: 1965,
};

const episodes = (count: number, seen: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `e${i + 1}`,
    number: i + 1,
    title: `Title ${i + 1}`,
    airDate: "2024-06-26",
    runtimeMin: 30,
    overview: "What happens in this one.",
    stillUrl: null,
    voteAverage: 7.8,
    voteCount: 40,
    reviewCount: 0,
    reviewAverage: null,
    myRating: null,
    commentCount: 0,
    watchCount: i < seen ? 1 : 0,
    seen: i < seen,
    watches: [],
  }));

const progress = (status: string, at: Record<string, unknown> = {}) => ({
  status,
  season: null,
  episode: null,
  page: null,
  pageCount: null,
  playtimeMinutes: null,
  updatedAt: WHEN,
  ...at,
});

const achievement = (key: string, tier: string | null, unlocked: boolean) => ({
  key,
  family: "volume",
  tierOf: tier ? key.replace(`_${tier}`, "") : null,
  tier,
  xpAward: 15,
  unlockedAt: unlocked ? WHEN : null,
  progress: unlocked ? null : { current: 12, target: 25 },
  rarity: null,
  secret: false,
  unlocked,
  equipped: false,
});

const REPORT = {
  id: "r1",
  targetType: "COMMENT",
  targetId: "c1",
  category: "SPOILER",
  motif: null,
  reason: null,
  createdAt: WHEN,
  target: {
    label: "I would never have guessed how it ends.",
    targetOwnerUsername: "alice",
    deleted: false,
    authorDeleted: false,
  },
};

const DECISION = {
  removeAvatar: false,
  clearBio: false,
  changeName: false,
  newDisplayName: "",
  suspend: false,
  suspendFor: "7",
  suspendDate: "",
  deleteAccount: false,
  reasonText: "",
  legalBasis: "TOS_BREACH",
  tosClause: "",
};

const saga = ["Dune", "Dune: Part Two", "Dune: Part Three"].map((title, i) => ({
  id: `s${i}`,
  title,
  coverUrl: COVERS[i],
  href: "/app/media",
  meta: String(2021 + i * 3),
  position: null,
  upcoming: i === 2,
  seen: i === 0,
  dropped: false,
  segmentClass: i === 0 ? "bg-success" : "bg-surface-2",
  badge: null,
}));
const SAGA_WORDS = {
  progress: ({ seen, total }: { seen: number; total: number }) =>
    `${seen} / ${total}`,
  label: "Mark all as watched",
  status: "Watched",
  finish: async () => true,
};

const LIB = "lib/";
const APP = "routes/app/";
const EPISODES = `${APP}media/[type]/[id]/components/`;

/** By the part of the app they belong to. */
export const WINDOWS: Record<string, WindowExample[]> = {
  Works: [
    {
      path: `${LIB}reviews/ReviewFormModal.svelte`,
      props: {
        title: "Dune",
        meta: "Frank Herbert",
        imageUrl: COVERS[1],
        targetType: "BOOK",
        targetId: "w1",
        review: {
          rating: 8,
          text: "Every faction has its reasons.",
          visibility: "PUBLIC",
        },
        onSaved: nothing,
        onDeleted: nothing,
      },
    },
    {
      path: `${LIB}work/ShareWorkModal.svelte`,
      props: { work: WORK, backdropUrl: COVERS[1] },
      answers: FRIENDS,
    },
    {
      path: `${LIB}work/WorkSheet.svelte`,
      only: "phone",
      props: { work: { ...WORK, kind: "BOOK" } },
      answers: [
        [
          /^\/books\/open_library\//,
          {
            title: "Dune",
            coverUrl: COVERS[1],
            year: 1965,
            authors: ["Frank Herbert"],
            commentTargetId: null,
            entry: null,
          },
        ],
        ...FRIENDS,
      ],
    },
    {
      path: `${LIB}lists/AddToListModal.svelte`,
      props: { targetType: "BOOK", targetId: "w1", href: "/app/books" },
    },
    {
      path: `${LIB}sessions/stage/SessionForm.svelte`,
      props: {
        title: "Reading session",
        book: { pageCount: 605, currentPage: 210 },
        quickDurations: [15, 30, 60],
        initial: {
          durationMinutes: 30,
          occurredOn: "2026-12-26",
          notes: null,
          startPage: 210,
          endPage: 240,
        },
        onSubmit: nothing,
      },
    },
    {
      path: `${LIB}media/WatchOffers.svelte`,
      press: true,
      props: {
        title: "Dune",
        offers: {
          region: "FR",
          flatrate: [{ id: 8, name: "Netflix", logoUrl: null }],
          free: [],
          ads: [],
          rent: [{ id: 2, name: "Apple TV", logoUrl: null }],
          buy: [{ id: 2, name: "Apple TV", logoUrl: null }],
          link: null,
        },
      },
    },
    {
      path: `${LIB}games/GameLanguagePill.svelte`,
      press: true,
      props: {
        languages: ["en-US", "fr-FR", "it-IT", "de-DE", "ja-JP"].map(
          (locale, i) => ({
            locale,
            interface: true,
            subtitles: i < 4,
            audio: i < 3,
          }),
        ),
      },
    },
    {
      path: `${LIB}work/stage/FriendsBlock.svelte`,
      press: true,
      props: {
        domain: "MEDIA",
        data: {
          seasons: [8, 10, 10],
          me: progress("WATCHING", { season: 2, episode: 3 }),
          friends: [
            {
              user: ALICE,
              rating: 8,
              ...progress("WATCHING", { season: 3, episode: 6 }),
            },
            { user: DAVID, rating: 9.5, ...progress("COMPLETED") },
            {
              user: EMMA,
              rating: null,
              ...progress("WATCHING", { season: 1, episode: 5 }),
            },
          ],
        },
      },
    },
    {
      path: `${EPISODES}EpisodePanel.svelte`,
      props: {
        episode: episodes(3, 0)[2],
        seasonNumber: 3,
        code: "S03E03",
        tracked: true,
        now: new Date(),
        tmdbSourceId: null,
        previous: null,
        next: null,
        onMark: nothing,
        onRewatch: nothing,
        onUndo: nothing,
        onReview: nothing,
        onRated: nothing,
      },
    },
    {
      path: `${EPISODES}GoToEpisode.svelte`,
      props: {
        now: new Date(),
        title: () => "Season 1",
        onGo: nothing,
        tabs: [
          {
            key: "1",
            seasonNumber: 1,
            range: { from: 1, to: 200 },
            episodes: episodes(200, 72),
          },
        ],
      },
    },
    {
      path: `${LIB}sagas/SagaFinishModal.svelte`,
      props: {
        title: "Dune",
        members: saga,
        finishing: SAGA_WORDS,
        invalidates: [],
      },
    },
    {
      path: `${LIB}sagas/SagaSheet.svelte`,
      only: "phone",
      props: {
        saga: {
          key: "dune",
          title: "Dune",
          kind: null,
          members: saga,
          next: saga[1],
          seen: 1,
          released: 2,
          finishedAt: null,
        },
        finishing: SAGA_WORDS,
        onAdd: nothing,
        onFinish: nothing,
      },
    },
    {
      path: `${LIB}ui/Lightbox.svelte`,
      props: {
        images: COVERS.map((src, i) => ({ src, alt: `Image ${i + 1}` })),
      },
    },
  ],
  "Library and lists": [
    {
      path: `${LIB}library/SavedViewBar.svelte`,
      press: true,
      props: {
        domain: "MEDIA",
        current: { statuses: ["PLANNED"], types: ["MOVIE"] },
        kept: ["To watch", "Films"],
        keptSort: "Title",
        defaultSort: "recent",
        activeId: null,
        onApply: nothing,
      },
      answers: [[/^\/saved-views/, []]],
    },
    { path: `${LIB}lists/ListFormModal.svelte`, props: { onSaved: nothing } },
    {
      path: `${LIB}lists/ListEditorsModal.svelte`,
      props: { listId: "l1", owner: ALICE },
      answers: [
        [/^\/lists\/l1\/members\/candidates/, [EMMA, HUGO]],
        [/^\/lists\/l1\/members/, [{ user: DAVID, createdAt: WHEN }]],
      ],
    },
    {
      path: `${APP}lists/[id]/components/ListItemNoteModal.svelte`,
      props: {
        listId: "l1",
        listTitle: "Essential science fiction",
        item: {
          id: "i1",
          targetType: "BOOK",
          targetId: "w1",
          position: 1,
          addedAt: WHEN,
          note: "The one to start with.",
          target: { title: "Dune", imageUrl: COVERS[1] },
        },
        onSaved: nothing,
      },
    },
    {
      path: `${LIB}books/ReadingGoalEditModal.svelte`,
      props: { year: 2026, goal: { year: 2026, target: 12, completed: 3 } },
    },
    {
      path: `${LIB}books/ScanIsbnModal.svelte`,
      props: { ondetect: nothing, onmanual: nothing },
    },
    {
      path: `${LIB}stats/StatsWorksModal.svelte`,
      props: {
        title: "Science fiction",
        loading: false,
        works: ["Dune", "Hyperion", "Solaris"].map((title, i) => ({
          domain: "BOOKS",
          type: null,
          source: "openlibrary",
          sourceId: `OL${i}W`,
          title,
          imageUrl: COVERS[i],
          coverUrl: COVERS[i],
          href: `/app/books/OL${i}W`,
          rating: 9 - i,
        })),
      },
    },
    {
      path: `${LIB}home/WidgetCatalogModal.svelte`,
      props: { placed: new Set(["LEVEL"]), onpick: nothing },
    },
    {
      path: `${LIB}home/widgets/NotePaper.svelte`,
      press: true,
      props: {
        widget: {
          id: "n1",
          type: "NOTE",
          config: { text: "To watch\nThe Christmas film" },
        },
      },
    },
  ],
  "Profile and friends": [
    {
      path: `${LIB}profile/ProfileEditor.svelte`,
      props: {
        user: {
          username: "alice",
          displayName: "Alice Martin",
          bio: "Series, games, books.",
          avatarUrl: null,
        },
        onSaved: nothing,
      },
    },
    {
      path: `${LIB}profile/GhostSwitchModal.svelte`,
      props: {
        impact: {
          followersToRemove: 7,
          outgoingFollowsToCancel: 1,
          listsToDowngrade: 2,
        },
        loading: false,
        onconfirm: nothing,
      },
    },
    {
      path: `${LIB}profile/ProfileRelations.svelte`,
      props: {
        username: "alice",
        kind: "followers",
        manage: true,
      },
      answers: [
        [/^\/social\/users\/alice\/followers/, [DAVID, EMMA]],
        [/^\/social\/users\/alice\/following/, [DAVID, HUGO]],
        [
          /^\/social\/feed/,
          page([
            {
              id: "a1",
              type: "FINISHED",
              domain: "BOOKS",
              title: "Dune",
              data: {},
              count: 1,
              createdAt: WHEN,
              actor: DAVID,
            },
          ]),
        ],
      ],
    },
    {
      path: `${LIB}profile/ShareProfileModal.svelte`,
      props: { username: "alice", displayName: "Alice Martin" },
    },
    { path: `${LIB}profile/ScanProfileModal.svelte` },
    {
      path: `${LIB}ui/AvatarLightbox.svelte`,
      props: { seed: "alice", url: null },
    },
    { path: `${LIB}gamification/XpHistoryModal.svelte`, props: { xp: 1200 } },
    {
      path: `${APP}achievements/components/AchievementDetail.svelte`,
      props: {
        equippedCount: 1,
        group: {
          id: "cinephile",
          family: "volume",
          masked: false,
          unlockedCount: 1,
          reachedTier: "bronze",
          entries: [
            achievement("cinephile_bronze", "bronze", true),
            achievement("cinephile_silver", "silver", false),
          ],
        },
      },
    },
    {
      path: `${LIB}gamification/BadgePicker.svelte`,
      props: {
        entries: [
          achievement("first_episode", null, true),
          achievement("night_owl_bronze", "bronze", true),
        ],
      },
    },
    {
      path: `${LIB}social/ActivityReactorsSheet.svelte`,
      props: {
        eventId: "a1",
        counts: [
          { emote: "LAUGH", count: 1 },
          { emote: "LOVE", count: 2 },
        ],
      },
      answers: [
        [
          /^\/social\/activity\/a1\/reactors/,
          [
            { user: ALICE, emote: "LAUGH" },
            { user: DAVID, emote: "LOVE" },
            { user: EMMA, emote: "LOVE" },
          ],
        ],
      ],
    },
    {
      path: `${LIB}chat/SendToFriendsModal.svelte`,
      props: {
        title: "Send to friends",
        preview: "Dune",
        icon: "send",
        sendLabel: (count: number) => `Send (${count})`,
        send: async () => ({ sent: 1 }),
      },
      answers: FRIENDS,
    },
    {
      path: `${LIB}chat/InviteFriendModal.svelte`,
      answers: [
        [
          /^\/users\/me\/invitation/,
          {
            url: "https://loomkeep.example/register?invite=example",
            joinedCount: 2,
          },
        ],
      ],
    },
    {
      path: `${LIB}reports/ReportModal.svelte`,
      props: {
        title: "Report a comment",
        targetType: "COMMENT",
        subject: {
          title: "Alice Martin",
          detail: "I would never have guessed how it ends.",
          avatar: { seed: "alice", url: null },
        },
        onSubmit: nothing,
      },
    },
  ],
  "Account and settings": [
    {
      path: `${LIB}auth/ReauthModal.svelte`,
      props: { reason: "To change your email address" },
      answers: [[/reauth/, { methods: ["password", "webauthn", "totp"] }]],
    },
    { path: `${LIB}auth/TermsReacceptance.svelte`, blocking: true },
    {
      path: `${APP}settings/components/MfaTotpSetupModal.svelte`,
      props: {
        otpauthUri: "otpauth://totp/Loomkeep:example?secret=EXAMPLE",
        secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
        busy: false,
        invalid: false,
        onconfirm: nothing,
      },
    },
    {
      path: `${APP}settings/components/RecoveryCodesModal.svelte`,
      props: {
        codes: Array.from({ length: 8 }, (_, i) => `EXAM-PLE${i}`),
        accountEmail: "alice@example.com",
      },
    },
    {
      path: `${APP}settings/components/PrivacyModesModal.svelte`,
      props: { current: "PUBLIC" },
    },
    { path: `${APP}settings/integrations/components/ApiKeyCreateModal.svelte` },
    {
      path: `${LIB}ee/feeds/FeedLinksModal.svelte`,
      props: {
        title: "Activity feed",
        tokenKey: ["catalog", "feed"],
        getToken: async () => ({ token: "example" }),
        regenerateToken: async () => ({ token: "example" }),
        confirm: "The old link stops working.",
        privacy: "Whoever has this link sees your activity.",
        children: createRawSnippet(() => ({
          render: () => "<p>https://loomkeep.example/feed</p>",
        })),
      },
    },
  ],
  Administration: [
    {
      path: `${APP}admin/components/InstanceSurveyDialog.svelte`,
      answers: [[/^\/admin\/survey/, { state: "modal" }]],
    },
    {
      path: `${APP}admin/imports/ImportDetailModal.svelte`,
      props: { id: "i1" },
      answers: [
        [
          /^\/admin\/imports\/i1/,
          {
            status: "SUCCESS",
            id: "i1",
            userId: "u1",
            identifier: "alice@example.com",
            sourceId: "trakt",
            itemCount: 187,
            overwrite: false,
            tiles: null,
            summary: "187 titles",
            error: null,
            startedAt: "2026-06-04T10:00:00.000Z",
            finishedAt: "2026-06-04T10:02:00.000Z",
          },
        ],
      ],
    },
    {
      path: `${APP}admin/newsletter/NewsletterPreviewModal.svelte`,
      props: {
        send: {
          id: "n1",
          quackbackChangelogId: "c1",
          title: "Session timer",
          recipientCount: 128,
          failedCount: 0,
          interrupted: false,
          sentAt: WHEN,
        },
      },
      answers: [
        [
          /^\/admin\/newsletter/,
          { subject: "Session timer", html: "<h1>Session timer</h1>" },
        ],
      ],
    },
    {
      path: `${APP}admin/reports/ReportDecisionModal.svelte`,
      props: {
        report: REPORT,
        mode: "take-down",
        draft: DECISION,
        suspendUntil: null,
        busy: false,
        error: null,
        fieldErrors: {},
        ondecide: nothing,
      },
    },
    { path: `${APP}admin/users/components/InviteUserModal.svelte` },
    {
      path: `${APP}admin/users/components/DeleteUserModal.svelte`,
      props: {
        username: "alice",
        displayName: "Alice Martin",
        busy: false,
        error: null,
        fieldErrors: {},
        onConfirm: nothing,
      },
    },
    {
      path: `${APP}admin/users/components/UserActivityModal.svelte`,
      props: {
        kind: "followers",
        loading: false,
        error: null,
        owner: "Alice Martin",
        count: 2,
        reviews: [],
        comments: [],
        followers: [DAVID, EMMA],
        following: [],
        lists: [],
        reportsAgainst: [],
        onRetry: nothing,
      },
    },
    {
      path: `${APP}admin/users/components/UserLibraryModal.svelte`,
      props: {
        userId: "u1",
        kind: "books",
        title: "Books",
        owner: "Alice Martin",
        count: 0,
      },
      answers: [[/^\/admin\/users\/u1/, page([])]],
    },
    {
      path: `${LIB}ui/ConfirmationModal.svelte`,
      props: {
        title: "Remove Dune from the cache?",
        message: "No account follows it: nothing is lost.",
        confirmLabel: "Remove",
        work: { title: "Dune", imageUrl: COVERS[1] },
        danger: true,
        onConfirm: nothing,
      },
    },
  ],
};

/** Windows that only make sense on their page, and that page. */
export const ON_THEIR_PAGE: Record<string, string> = {
  [`${LIB}chat/ChatConversationRow.svelte`]: "/app/messages",
  [`${LIB}chat/ChatMessageItem.svelte`]: "/app/messages",
  [`${LIB}chat/ChatSharedWorks.svelte`]: "/app/messages",
  [`${LIB}chat/ChatWhereCard.svelte`]: "/app/messages",
  [`${LIB}chat/ChatWorkRow.svelte`]: "/app/messages",
  [`${LIB}comments/CommentThread.svelte`]: "/app/media",
  [`${LIB}comments/CommentsPanel.svelte`]: "/app/media",
  [`${EPISODES}EpisodesSection.svelte`]: "/app/media",
  [`${LIB}home/PhoneHomeEditor.svelte`]: "/app/settings/appearance/home",
  [`${LIB}library/LibraryEntrySheet.svelte`]: "/app/media",
  [`${LIB}library/LibraryFiltersPanel.svelte`]: "/app/media",
  [`${LIB}sessions/stage/SessionHistory.svelte`]: "/app/games",
  [`${LIB}shell/sidebars/MenuSheet.svelte`]: "/app",
  [`${LIB}lists/ListAddWorkButton.svelte`]: "/app/lists",
  [`${APP}lists/[id]/+page.svelte`]: "/app/lists",
  [`${APP}settings/components/MfaSection.svelte`]:
    "/app/settings/two-factor-authentication",
  [`${APP}settings/components/SecuritySection.svelte`]:
    "/app/settings/security",
  [`${APP}settings/delete-account/+page.svelte`]:
    "/app/settings/delete-account",
  [`${APP}settings/security/devices/+page.svelte`]:
    "/app/settings/security/devices",
  [`${APP}admin/backup/+page.svelte`]: "/app/admin/backup",
  [`${APP}admin/users/components/UserSensitiveSection.svelte`]:
    "/app/admin/users",
};

const COMPONENTS = import.meta.glob<{ default: Component }>([
  "/src/lib/**/*.svelte",
  "/src/routes/app/**/*.svelte",
]);

export const loadWindow = async (path: string): Promise<Component> =>
  (await COMPONENTS[`/src/${path}`]()).default;

/** "lib/lists/ListFormModal.svelte" → "ListFormModal" */
export const windowName = (path: string): string =>
  path
    .replace(/\/\+page\.svelte$/, "")
    .split("/")
    .at(-1)!
    .replace(".svelte", "");
