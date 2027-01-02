export const keys = {
  announcement: () => ["announcement"] as const,
  showcase: () => ["showcase"] as const,
  stats: {
    all: () => ["stats"] as const,
    books: () => ["stats", "books"] as const,
    games: () => ["stats", "games"] as const,
    music: () => ["stats", "music"] as const,
    podcasts: () => ["stats", "podcasts"] as const,
    podcastTemporal: (period: string) =>
      ["stats", "podcast-temporal", period] as const,
    dormantPodcasts: (kind: string) =>
      ["stats", "dormant-podcasts", kind] as const,
    social: () => ["stats", "social"] as const,
    video: () => ["stats", "video"] as const,
    videoTemporal: (period: string) =>
      ["stats", "video-temporal", period] as const,
    overview: (domain: string) => ["stats", "overview", domain] as const,
    piles: (domain: string) => ["stats", "piles", domain] as const,
    year: (domain: string) => ["stats", "year", domain] as const,
    // A drill-down's list: the works behind one clicked rating or decade bar.
    works: (domain: string, by: "rating" | "decade", value: number) =>
      ["stats", "works", domain, by, value] as const,
    videoSeries: (kind: string) => ["stats", "video-series", kind] as const,
  },
  gamification: {
    achievements: () => ["gamification", "achievements"] as const,
    pending: () => ["gamification", "pending"] as const,
    progression: () => ["gamification", "progression"] as const,
    xpHistory: () => ["gamification", "xpHistory"] as const,
    leaderboard: (scope: string, period: string) =>
      ["gamification", "leaderboard", scope, period] as const,
    onboarding: () => ["gamification", "onboarding"] as const,
  },
  books: {
    detail: (source: string, sourceId: string, edition?: string) =>
      ["books", "detail", source, sourceId, edition] as const,
    stored: (source: string, sourceId: string) =>
      ["books", "stored", source, sourceId] as const,
    editions: (source: string, sourceId: string) =>
      ["books", "editions", source, sourceId] as const,
    readingAll: () => ["books", "reading"] as const,
    reading: (sort: string) => ["books", "reading", sort] as const,
    readingGoals: () => ["books", "reading-goal"] as const,
    readingGoal: (year: number) => ["books", "reading-goal", year] as const,
    tracked: () => ["books", "tracked"] as const,
    // Keyed on whether the book is tracked: tracking it ties it to its series.
    saga: (seriesKey: string, tracked: boolean) =>
      ["books", "saga", seriesKey, tracked] as const,
    allSagas: () => ["books", "sagas"] as const,
    sagas: (filters: object) => ["books", "sagas", filters] as const,
    search: (query: string) => ["books", "search", query] as const,
    sessionsRoot: (entryId: string) => ["books", "sessions", entryId] as const,
    sessions: (entryId: string, page = 1) =>
      ["books", "sessions", entryId, page] as const,
  },
  games: {
    // Keyed on whether the game is tracked: tracking it ties it to its series.
    saga: (sourceId: string, tracked: boolean) =>
      ["games", "saga", sourceId, tracked] as const,
    allSagas: () => ["games", "sagas"] as const,
    sagas: (filters: object) => ["games", "sagas", filters] as const,
    playingAll: () => ["games", "playing"] as const,
    playing: (sort: string) => ["games", "playing", sort] as const,
    detail: (source: string, sourceId: string) =>
      ["games", "detail", source, sourceId] as const,
    stored: (source: string, sourceId: string) =>
      ["games", "stored", source, sourceId] as const,
    tracked: () => ["games", "tracked"] as const,
    platforms: () => ["games", "platforms"] as const,
    search: (query: string) => ["games", "search", query] as const,
    sessionsRoot: (entryId: string) => ["games", "sessions", entryId] as const,
    sessions: (entryId: string, page = 1) =>
      ["games", "sessions", entryId, page] as const,
    addons: (entryId: string) => ["games", "addons", entryId] as const,
  },
  music: {
    toListenAll: () => ["music", "to-listen"] as const,
    toListen: (sort: string) => ["music", "to-listen", sort] as const,
    detail: (source: string, sourceId: string) =>
      ["music", "detail", source, sourceId] as const,
    stored: (source: string, sourceId: string) =>
      ["music", "stored", source, sourceId] as const,
    extras: (source: string, sourceId: string) =>
      ["music", "extras", source, sourceId] as const,
    wikipedia: (source: string, sourceId: string, lang: string) =>
      ["music", "wikipedia", source, sourceId, lang] as const,
    trackCredits: (source: string, sourceId: string) =>
      ["music", "track-credits", source, sourceId] as const,
    tracked: () => ["music", "tracked"] as const,
    search: (query: string) => ["music", "search", query] as const,
  },
  podcasts: {
    detail: (source: string, sourceId: string) =>
      ["podcasts", "detail", source, sourceId] as const,
    /** Under the show's own key: what refreshes the page refreshes its episodes. */
    episodes: (
      source: string,
      sourceId: string,
      filters: { order: "asc" | "desc"; unheard: boolean; favorite: boolean },
    ) => ["podcasts", "detail", source, sourceId, "episodes", filters] as const,
    progress: (source: string, sourceId: string) =>
      ["podcasts", "detail", source, sourceId, "progress"] as const,
    tracked: () => ["podcasts", "tracked"] as const,
    toListen: () => ["podcasts", "to-listen"] as const,
    search: (query: string) => ["podcasts", "search", query] as const,
  },
  media: {
    detail: (type: string, sourceId: string) =>
      ["media", "detail", type, sourceId] as const,
    extras: (source: string, sourceId: string, region: string | null) =>
      ["media", "extras", source, sourceId, region] as const,
    saga: (type: string, sourceId: string, tracked: boolean) =>
      ["media", "saga", type, sourceId, tracked] as const,
    episodeMedia: (sourceId: string, season: number, episode: number) =>
      ["media", "episode-media", sourceId, season, episode] as const,
    seasonImages: (sourceId: string, season: number) =>
      ["media", "season-images", sourceId, season] as const,
  },
  calendar: {
    upcoming: () => ["calendar", "upcoming"] as const,
    premieres: () => ["calendar", "premieres"] as const,
  },
  import: {
    availability: () => ["import", "availability"] as const,
    history: () => ["import", "history"] as const,
    lastRun: () => ["import", "last-run"] as const,
    job: (source: string, jobId: string) =>
      ["import", "job", source, jobId] as const,
    // A manual match search in the review step.
    matchSearch: (domain: string, mediaType: string | null, query: string) =>
      ["import", "match-search", domain, mediaType, query] as const,
  },
  comments: {
    thread: (type: string, id: string) => ["comments", type, id] as const,
    count: (type: string, id: string) => ["comment-count", type, id] as const,
    // Under the thread's key, so what refreshes the thread refreshes it.
    preview: (type: string, id: string) =>
      ["comments", type, id, "preview"] as const,
  },
  account: {
    deletionSummary: () => ["account", "deletion-summary"] as const,
    dataOverview: () => ["account", "data-overview"] as const,
  },
  mfa: {
    status: () => ["mfa", "status"] as const,
    reauth: () => ["mfa", "reauth"] as const,
  },
  sessions: {
    all: () => ["sessions", "all"] as const,
  },
  apiKeys: {
    all: () => ["api-keys", "all"] as const,
    quota: () => ["api-keys", "quota"] as const,
  },
  sessionTimer: {
    current: () => ["session-timer"] as const,
  },
  ee: {
    status: () => ["ee", "status"] as const,
    // The bilan follows the services and the country the user picked.
    // Not keyed by the services: they change on the grid before they're
    // saved, and a fetch under the new key would read the old ones.
    subscriptions: () => ["ee", "subscriptions"] as const,
  },
  securityEvents: {
    all: () => ["security-events", "all"] as const,
  },
  verification: {
    invitation: (token: string) =>
      ["verification", "invitation", token] as const,
  },
  savedViews: {
    all: () => ["saved-views"] as const,
    contents: () => ["saved-views", "content"] as const,
    content: (id: string, filters: unknown) =>
      ["saved-views", "content", id, filters] as const,
  },
  lists: {
    all: () => ["lists"] as const,
    editable: () => ["lists", "editable"] as const,
    membership: (targetType: string, targetId: string) =>
      ["lists", "membership", targetType, targetId] as const,
    // `view` keeps a profile preview's answers apart from the owner's own.
    forUser: (username: string, view = "self") =>
      ["lists", "for-user", username, view] as const,
    members: (listId: string) => ["lists", "members", listId] as const,
    memberCandidates: (listId: string) =>
      ["lists", "member-candidates", listId] as const,
    detail: (listId: string) => ["lists", "detail", listId] as const,
  },
  calendarSubscribe: {
    token: () => ["calendar-subscribe", "token"] as const,
  },
  activityFeedSubscribe: {
    token: () => ["activity-feed-subscribe", "token"] as const,
  },
  arrSubscribe: {
    token: () => ["arr-subscribe", "token"] as const,
  },
  privacy: {
    settings: () => ["privacy", "settings"] as const,
  },
  reviews: {
    mine: (targetType: string, targetId: string) =>
      ["reviews", "mine", targetType, targetId] as const,
    /** Every sort of a target's community reviews, or one of them. */
    community: (targetType: string, targetId: string, sort?: string) =>
      sort
        ? (["reviews", "community", targetType, targetId, sort] as const)
        : (["reviews", "community", targetType, targetId] as const),
    summary: (targetType: string, targetId: string) =>
      ["reviews", "summary", targetType, targetId] as const,
    revisions: (targetType: string, targetId: string) =>
      ["reviews", "revisions", targetType, targetId] as const,
  },
  home: {
    all: () => ["home"] as const,
    favorites: (domain: string) => ["home", "favorites", domain] as const,
    onThisDay: (date: string) => ["home", "on-this-day", date] as const,
    myYear: (year: number) => ["home", "my-year", year] as const,
    tonightPick: () => ["home", "tonight-pick"] as const,
  },
  feed: {
    all: () => ["feed"] as const,
    list: (domain: string | null) => ["feed", "list", domain ?? "ALL"] as const,
    // The home widget's merged first pages — not the feed page's infinite
    // query, whose cached shape differs.
    home: (domains: string) => ["feed", "home", domains] as const,
    /** One page on its own, read for what each friend did last. */
    latest: () => ["feed", "latest"] as const,
  },
  chat: {
    all: () => ["chat"] as const,
    unread: () => ["chat", "unread"] as const,
    conversations: () => ["chat", "conversations"] as const,
    conversation: (id: string) => ["chat", "conversation", id] as const,
    messages: (id: string) => ["chat", "messages", id] as const,
    friends: (query: string) => ["chat", "friends", query] as const,
    pins: (id: string) => ["chat", "pins", id] as const,
    works: (id: string) => ["chat", "works", id] as const,
    workThreads: () => ["chat", "work-threads"] as const,
    commentSearch: (targetType: string, targetId: string, query: string) =>
      ["chat", "comment-search", targetType, targetId, query] as const,
    workThread: (targetType: string, targetId: string) =>
      ["chat", "work-thread", targetType, targetId] as const,
    search: (id: string, query: string) =>
      ["chat", "search", id, query] as const,
    linkPreviews: (urls: string[]) => ["chat-link-previews", ...urls] as const,
    recentWorks: (domains: string, kinds: string) =>
      ["chat", "recent-works", domains, kinds] as const,
    linkPreview: (url: string) => ["chat-link-preview", url] as const,
    messageSaga: (messageId: string) =>
      ["chat", "message-saga", messageId] as const,
    messageWhere: (messageId: string) =>
      ["chat", "message-where", messageId] as const,
  },
  // Outside ["chat"]: a reconnection refetches what's under it, and these
  // are catalogue searches.
  search: {
    all: () => ["search"] as const,
    works: (query: string, scope: "local" | "all") =>
      ["search", "works", scope, query] as const,
    recentWorks: () => ["search", "recent-works"] as const,
    creators: (query: string, scope: "all" | "people") =>
      ["search", "creators", scope, query] as const,
  },
  notifications: {
    /** Prefix of everything the bell and the notifications page show. */
    entries: () => ["notifications", "entries"] as const,
    counts: () => ["notifications", "entries", "counts"] as const,
    preview: () => ["notifications", "entries", "preview"] as const,
    history: (unread: boolean) =>
      ["notifications", "entries", "history", unread] as const,
    pushDevices: () => ["notifications", "push-devices"] as const,
  },
  social: {
    followRequests: () => ["social", "follow-requests"] as const,
    blockedUsers: () => ["social", "blocked-users"] as const,
    invitation: () => ["social", "invitation"] as const,
    members: () => ["social", "members"] as const,
    memberSearch: (q: string) => ["social", "members", "search", q] as const,
    memberSuggestions: () => ["social", "members", "suggestions"] as const,
    activityReactors: (eventId: string) =>
      ["social", "activity-reactors", eventId] as const,
    workFriends: (targetType: string, targetId: string) =>
      ["social", "work-friends", targetType, targetId] as const,
  },
  // `view` keeps a profile preview's answers apart from the owner's own.
  profile: {
    allActivity: () => ["profile", "activity"] as const,
    activity: (username: string, view = "self") =>
      ["profile", "activity", username, view] as const,
    myReviews: () => ["profile", "my-reviews"] as const,
    detail: (username: string, view = "self") =>
      ["profile", "detail", username, view] as const,
    figures: (username: string, year: number, view = "self") =>
      ["profile", "figures", username, view, year] as const,
    connections: (
      username: string,
      kind: "followers" | "following",
      view = "self",
    ) => ["profile", "connections", username, kind, view] as const,
  },
  library: {
    all: () => ["library"] as const,
    browseDomain: (domain: string) => ["library", "browse", domain] as const,
    domainCounts: () => ["library", "domain-counts"] as const,
    watching: () => ["library", "watching"] as const,
    plannedMovies: () => ["library", "planned-movies"] as const,
    // Under "library": a status changed anywhere refreshes them.
    musicDiscography: (source: string, sourceId: string) =>
      ["library", "music-discography", source, sourceId] as const,
    musicArtists: () => ["library", "music-artists"] as const,
    sagas: (filters: object) => ["library", "sagas", filters] as const,
    dormant: () => ["library", "dormant"] as const,
    browse: (
      domain: string,
      filters: {
        query: string;
        statuses: string[];
        favoritesOnly: boolean;
        loan: string | null;
        ownership: string[];
        onMyServices: boolean;
        extra: unknown;
        sort: string;
        order: string;
      },
    ) => ["library", "browse", domain, filters] as const,
    // Under the same "browse" prefix as the list it sums, so whatever
    // refreshes one domain's list refreshes its pile too.
    pile: (
      domain: string,
      filters: {
        query: string;
        statuses: string[];
        favoritesOnly: boolean;
        loan: string | null;
        ownership: string[];
        onMyServices: boolean;
        extra: unknown;
      },
    ) => ["library", "browse", domain, "pile", filters] as const,
    statusCounts: (
      domain: string,
      filters: {
        query: string;
        favoritesOnly: boolean;
        loan: string | null;
        ownership: string[];
        onMyServices: boolean;
        extra: unknown;
      },
    ) => ["library", "browse", domain, "status-counts", filters] as const,
    // Whole library, catalogue-identity-keyed — drives the "already
    // tracked" flag on search results.
    tracked: () => ["library", "tracked"] as const,
  },
  links: {
    resolve: (url: string) => ["links", "resolve", url] as const,
  },
  catalog: {
    search: (filters: { query: string; type: string | undefined }) =>
      ["catalog", "search", filters] as const,
    watchProviders: (region: string | null) =>
      ["catalog", "watch-providers", region] as const,
    // Not keyed by the user's services, like the subscriptions bilan:
    // invalidated after a save instead (invalidate.streamingServices).
    discover: () => ["catalog", "discover"] as const,
    discoverShelf: (shelf: string) =>
      ["catalog", "discover", "shelf", shelf] as const,
    // Its "see all" page: every page so far, a shape of its own.
    discoverShelfPages: (shelf: string) =>
      ["catalog", "discover", "pages", shelf] as const,
  },
  creators: {
    person: (source: string, id: string) =>
      ["creators", "person", source, id] as const,
    authorProfile: (id: string) => ["creators", "authorProfile", id] as const,
    studio: (kind: string, source: string, id: string) =>
      ["creators", "studio", kind, source, id] as const,
    studioWorks: (
      kind: string,
      source: string,
      id: string,
      type: string,
      order: string,
    ) =>
      ["creators", "studio", kind, source, id, "works", type, order] as const,
    franchise: (source: string, id: string) =>
      ["creators", "franchise", source, id] as const,
    franchiseWorks: (source: string, id: string, order: string) =>
      ["creators", "franchise", source, id, "works", order] as const,
  },
  admin: {
    overview: () => ["admin", "overview"] as const,
    instanceSettings: () => ["admin", "instance-settings"] as const,
    survey: () => ["admin", "survey"] as const,
    domainAccounts: () =>
      ["admin", "instance-settings", "domain-accounts"] as const,
    reportsPendingCount: () => ["admin", "reports-pending-count"] as const,
    newsletterSends: () => ["admin", "newsletter-sends"] as const,
    newsletterPreview: (id: string, locale: string) =>
      ["admin", "newsletter-preview", id, locale] as const,
    update: () => ["admin", "update"] as const,
    upgradeNotes: (from: string, to: string) =>
      ["admin", "upgrade-notes", from, to] as const,
    emailTemplates: () => ["admin", "email-templates"] as const,
    pushDevices: (email: string) => ["admin", "push-devices", email] as const,
    pushSummary: () => ["admin", "push-summary"] as const,
    accountsStats: () => ["admin", "accounts-stats"] as const,
    catalogueStats: () => ["admin", "catalogue-stats"] as const,
    socialStats: () => ["admin", "social-stats"] as const,
    systemStats: () => ["admin", "system-stats"] as const,
    userOptions: (search: string) => ["admin", "user-options", search] as const,
    services: () => ["admin", "services"] as const,
    jobs: () => ["admin", "jobs"] as const,
    backups: () => ["admin", "backups"] as const,
    securityEvents: (filters: { type: string | null; identifier: string }) =>
      ["admin", "security-events", filters] as const,
    securitySummary: () => ["admin", "security-summary"] as const,
    cacheItems: (filters: {
      domain: string;
      search: string;
      sort: string;
      orphansOnly: boolean;
    }) => ["admin", "cache-items", filters] as const,
    users: (filters: {
      query: string;
      filter: string;
      createdFrom: string;
      createdTo: string;
      activeFrom: string;
      activeTo: string;
      mfa: string;
      newsletter: string;
      push: string;
      session: string;
      domain: string;
      sort: string;
      dir: string;
    }) => ["admin", "users", filters] as const,
    /** Every page and filter of the accounts list, for invalidation. */
    allUsers: () => ["admin", "users"] as const,
    user: (userId: string) => ["admin", "user", userId] as const,
    invitations: (filters?: { query: string; status: string }) =>
      filters
        ? (["admin", "invitations", filters] as const)
        : (["admin", "invitations"] as const),
    userSessions: (userId: string) =>
      ["admin", "user-sessions", userId] as const,
    userLibraryStats: (userId: string) =>
      ["admin", "user-library-stats", userId] as const,
    userLibrary: (userId: string, kind: string) =>
      ["admin", "user-library", userId, kind] as const,
    userReviews: (userId: string) => ["admin", "user-reviews", userId] as const,
    userComments: (userId: string) =>
      ["admin", "user-comments", userId] as const,
    userFollowers: (userId: string) =>
      ["admin", "user-followers", userId] as const,
    userFollowing: (userId: string) =>
      ["admin", "user-following", userId] as const,
    userLists: (userId: string) => ["admin", "user-lists", userId] as const,
    userReportsAgainst: (userId: string) =>
      ["admin", "user-reports-against", userId] as const,
    importRuns: (filters: {
      source: string;
      status: string;
      userId: string | null;
      from?: string;
      to?: string;
    }) => ["admin", "import-runs", filters] as const,
    importDetail: (id: string) => ["admin", "import-detail", id] as const,
    importSummary: () => ["admin", "import-summary"] as const,
    reports: (filters: { status: string; reporterId: string | null }) =>
      ["admin", "reports", filters] as const,
    allReports: () => ["admin", "reports"] as const,
    reportsSummary: () => ["admin", "reports-summary"] as const,
  },
  transparency: (year: number | undefined) => ["transparency", year] as const,
  starter: {
    all: () => ["starter"] as const,
    deck: (domain: string, lot: number) => ["starter", domain, lot] as const,
  },
} as const;
