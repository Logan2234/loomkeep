import { DOMAINS } from "#lib/constants/domains.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { type FeatureBadgeKey } from "#lib/shell/feature-badges.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import { Domain } from "@loomkeep/shared/enums";
import { auth } from "../auth/auth.svelte";
import { m } from "../paraglide/messages.js";
import type { IconName } from "../types/icon-name";
import { orderedDomains } from "../work/domain-availability";

// Stable id of a destination; also the value stored in the user's bottom-bar
// shortcut list. `library` is the domain fan (no route of its own).
export type NavId =
  | "home"
  | "search"
  | "library"
  | "media"
  | "games"
  | "books"
  | "music"
  | "podcasts"
  | "boardgames"
  | "calendar"
  | "stats"
  | "leaderboard"
  | "feed"
  | "messages"
  | "alerts"
  | "profile"
  | "settings"
  | "admin";

export interface Destination {
  id: NavId;
  href: string;
  label: string;
  icon: IconName;
  match(path: string): boolean;
  /** Hidden when the user has this domain off. */
  domain?: Domain;
  /** Shown while at least one of these domains is on (vs. `domain`: that one). */
  anyDomain?: Domain[];
  /**
   * A planned domain without a screen: not clickable, with a "Soon" badge, and
   * kept out of the Library fan. `href`/`match` stay (list key) but are never
   * followed.
   */
  comingSoon?: boolean;
  /** Only surfaced to admins (the /admin entry). */
  adminOnly?: boolean;
  /** Hidden while the instance has social features off. */
  social?: boolean;
  /** Hidden while the instance has gamification off. */
  gamification?: boolean;
  /** Hidden unless the menu asks for Messages (see `GateOptions.messages`). */
  messages?: boolean;
  /** Hidden unless the menu holds the bell (see `GateOptions.alerts`). */
  alerts?: boolean;
  /** One line under its label in the menu sheet. */
  hint?: () => string;
  /** Key into feature-badges.ts — shows a "Nouveau" dot while its window is open. */
  newBadgeKey?: FeatureBadgeKey;
}

export interface NavSection {
  label?: string;
  items: Destination[];
}

export const MESSAGES_HREF = "/app/messages";
export const ALERTS_HREF = "/app/notifications";

const feedLabel = () => (isUiV2() ? m.common_activity_feed() : m.nav_feed());

// Labels are getters: read when drawn, in the locale of the moment, not the
// one the module happened to load in.
const DESTINATIONS: Record<NavId, Destination> = {
  home: {
    id: "home",
    href: "/app",
    get label() {
      return m.common_home();
    },
    icon: "home",
    match: (p) => p === "/app",
  },
  search: {
    id: "search",
    href: "/app/search",
    get label() {
      return m.common_search();
    },
    icon: "search",
    match: (p) => p.startsWith("/app/search"),
  },
  // Drawn by LibraryTab, which opens the domains rather than a page.
  library: {
    id: "library",
    href: "#library",
    get label() {
      return m.common_library();
    },
    icon: "library",
    match: () => false,
  },
  media: {
    id: "media",
    href: DOMAINS.MEDIA.href,
    get label() {
      return DOMAINS.MEDIA.label;
    },
    icon: DOMAINS.MEDIA.icon,
    domain: Domain.MEDIA,
    match: (p) => p.startsWith(DOMAINS.MEDIA.href),
  },
  games: {
    id: "games",
    href: DOMAINS.GAMES.href,
    get label() {
      return DOMAINS.GAMES.label;
    },
    icon: DOMAINS.GAMES.icon,
    domain: Domain.GAMES,
    match: (p) => p.startsWith(DOMAINS.GAMES.href),
  },
  books: {
    id: "books",
    href: DOMAINS.BOOKS.href,
    get label() {
      return DOMAINS.BOOKS.label;
    },
    icon: DOMAINS.BOOKS.icon,
    domain: Domain.BOOKS,
    match: (p) => p.startsWith(DOMAINS.BOOKS.href),
  },
  music: {
    id: "music",
    href: DOMAINS.MUSIC.href,
    get label() {
      return DOMAINS.MUSIC.label;
    },
    icon: DOMAINS.MUSIC.icon,
    domain: Domain.MUSIC,
    match: (p) => p.startsWith(DOMAINS.MUSIC.href),
  },
  podcasts: {
    id: "podcasts",
    href: DOMAINS.PODCASTS.href,
    get label() {
      return DOMAINS.PODCASTS.label;
    },
    icon: DOMAINS.PODCASTS.icon,
    domain: Domain.PODCASTS,
    match: (p) => p.startsWith(DOMAINS.PODCASTS.href),
  },
  boardgames: {
    id: "boardgames",
    href: DOMAINS.BOARDGAMES.href,
    get label() {
      return DOMAINS.BOARDGAMES.label;
    },
    icon: DOMAINS.BOARDGAMES.icon,
    domain: Domain.BOARDGAMES,
    comingSoon: true,
    match: () => false,
  },
  calendar: {
    id: "calendar",
    href: "/app/calendar",
    get label() {
      return m.common_calendar();
    },
    icon: "calendar",
    anyDomain: [Domain.MEDIA, Domain.GAMES],
    hint: m.nav_menu_calendar_hint,
    match: (p) => p.startsWith("/app/calendar"),
  },
  stats: {
    id: "stats",
    href: "/app/stats",
    get label() {
      return m.common_stats();
    },
    icon: "stats",
    hint: m.nav_menu_stats_hint,
    match: (p) => p.startsWith("/app/stats"),
  },
  leaderboard: {
    id: "leaderboard",
    href: "/app/leaderboard",
    get label() {
      return m.gamification_leaderboard_title();
    },
    icon: "crown",
    social: true,
    gamification: true,
    hint: m.nav_menu_leaderboard_hint,
    match: (p) => p.startsWith("/app/leaderboard"),
  },
  feed: {
    id: "feed",
    href: "/app/feed",
    get label() {
      return feedLabel();
    },
    icon: "activity",
    social: true,
    hint: m.nav_menu_feed_hint,
    match: (p) => p.startsWith("/app/feed"),
  },
  messages: {
    id: "messages",
    href: MESSAGES_HREF,
    get label() {
      return m.chat_title();
    },
    icon: "message",
    messages: true,
    match: (p) => p.startsWith(MESSAGES_HREF),
  },
  alerts: {
    id: "alerts",
    href: ALERTS_HREF,
    get label() {
      return m.common_notifications();
    },
    icon: "bell",
    alerts: true,
    match: (p) => p.startsWith(ALERTS_HREF),
  },
  profile: {
    id: "profile",
    href: "/app/profile",
    get label() {
      return m.nav_profile();
    },
    icon: "user",
    match: (p) => p === "/app/profile",
  },
  settings: {
    id: "settings",
    href: "/app/settings",
    get label() {
      return m.common_settings();
    },
    icon: "gear",
    match: (p) => p.startsWith("/app/settings"),
  },
  admin: {
    id: "admin",
    href: "/app/admin",
    get label() {
      return m.common_admin();
    },
    icon: "shield",
    adminOnly: true,
    match: (p) => p.startsWith("/app/admin"),
  },
};

/** The bell on its own, for the admin's menu, which lists other pages. */
export const ALERTS_ENTRY = DESTINATIONS.alerts;

// The desktop rail's sections, and what the board and dock skins flatten.
const NAVIGATION: { label?: string; ids: NavId[] }[] = [
  // What waits for an answer comes before the works.
  { ids: ["home", "search", "messages", "alerts"] },
  {
    get label() {
      return isUiV2() ? m.common_library() : m.nav_section_library();
    },
    ids: ["media", "games", "books", "music", "podcasts", "boardgames"],
  },
  {
    get label() {
      return m.nav_section_tracking();
    },
    ids: ["calendar", "stats", "leaderboard", "feed"],
  },
];

interface GateOptions {
  isDomainEnabled: (domain: Domain) => boolean;
  /** Whether social features are enabled on this deployment (default false). */
  socialEnabled?: boolean;
  /** Whether gamification is enabled on this deployment (default false). */
  gamificationEnabled?: boolean;
  isAdmin?: boolean;
  /** Lists Messages. Left out by the phone, whose edge tab carries it. */
  messages?: boolean;
  /** Lists the notifications, whose panel the entry opens. Desktop V2 only. */
  alerts?: boolean;
}

const isVisible = (d: Destination, opts: GateOptions): boolean =>
  (!d.domain || opts.isDomainEnabled(d.domain)) &&
  (!d.anyDomain || d.anyDomain.some(opts.isDomainEnabled)) &&
  (!d.adminOnly || !!opts.isAdmin) &&
  (!d.social || !!opts.socialEnabled) &&
  (!d.gamification || !!opts.gamificationEnabled) &&
  (!d.messages || !!opts.messages) &&
  (!d.alerts || !!opts.alerts);

/** In the user's domain display order (see settings' Domaines section). */
function byDomainOrder(destinations: Destination[]): Destination[] {
  const rank = new Map(
    orderedDomains(auth.user?.domainOrder).map((d, i) => [d, i]),
  );
  return [...destinations].sort(
    (a, b) =>
      (rank.get(a.domain!) ?? Infinity) - (rank.get(b.domain!) ?? Infinity),
  );
}

/**
 * Only a section whose every item is a domain follows the user's order: a
 * mixed one like Tracking keeps its authored order.
 */
const sortByDomainOrder = (items: Destination[]): Destination[] =>
  items.every((item) => item.domain) ? byDomainOrder(items) : items;

/**
 * `NAVIGATION` sections filtered to what's visible on this deployment/user.
 * `includeComingSoon` defaults to true (the desktop rail renders a planned
 * domain dimmed with a "Bientôt" badge); the board/dock/mobile-bar skins have
 * no room for a non-clickable tile and pass `false` to drop it entirely.
 */
export function visibleNavSections(
  opts: GateOptions,
  { includeComingSoon = true }: { includeComingSoon?: boolean } = {},
): NavSection[] {
  return NAVIGATION.map((section) => ({
    label: section.label,
    items: sortByDomainOrder(
      section.ids
        .map((id) => DESTINATIONS[id])
        .filter(
          (item) =>
            isVisible(item, opts) && (includeComingSoon || !item.comingSoon),
        ),
    ),
  })).filter((section) => section.items.length > 0);
}

/** Flat counterpart of {@link visibleNavSections}, for skins with no section grouping. */
export function visibleNavItems(
  opts: GateOptions,
  filterOpts?: { includeComingSoon?: boolean },
): Destination[] {
  return visibleNavSections(opts, filterOpts).flatMap((s) => s.items);
}

// Mobile navigation
// The bottom tab bar shows a short, user-orderable subset of the destinations
// around the Library tab, which opens the domains as a fan, and the menu sheet
// pulled up from the bar shows the rest, grouped. Messages and Alerts live in
// their own edge tab.

/** The name under a tab of the bottom bar, where a long one doesn't fit. */
export function tabLabel(
  destination: Pick<Destination, "id" | "label">,
): string {
  if (!isUiV2()) return destination.label;
  if (destination.id === "library") return m.nav_library_short();
  if (destination.id === "profile") return m.nav_profile_short();
  if (destination.id === "feed") return m.nav_feed();
  return destination.label;
}

/** How the menu sheet groups what the bar and the Library fan don't carry. */
const MENU_GROUPS: { label: string; ids: NavId[] }[] = [
  {
    get label() {
      return m.nav_section_essentials();
    },
    ids: ["home", "search"],
  },
  {
    get label() {
      return m.nav_section_tracking();
    },
    ids: ["calendar", "stats", "leaderboard", "feed"],
  },
  {
    get label() {
      return m.common_account();
    },
    ids: ["settings", "admin"],
  },
];

// Bottom bar when the user hasn't customised it, Library aside: it is always
//  there, inserted at the centre (see resolveBottomShortcuts).
export const DEFAULT_BOTTOM_SHORTCUTS: NavId[] = [
  "home",
  "search",
  "calendar",
  "profile",
];

// Destinations the user may pin around Library. The domains are reached
//  through it, Messages and Alerts through the edge tab.
const BOTTOM_SHORTCUT_CHOICES: NavId[] = [
  "home",
  "search",
  "calendar",
  "stats",
  "leaderboard",
  "feed",
  "profile",
  "settings",
  "admin",
];

export function isBottomShortcutChoice(id: string): id is NavId {
  return (BOTTOM_SHORTCUT_CHOICES as string[]).includes(id);
}

/** Where Library sits among `count` other tabs: the centre, or just right of it. */
const libraryIndex = (count: number): number => Math.ceil(count / 2);

// Resolve the stored ids into visible destinations, dropping any gated out by
//  the user's enabled domains / admin role, with Library at the centre.
export const resolveBottomShortcuts = (
  ids: readonly string[],
  opts: GateOptions,
): Destination[] => {
  const others = ids
    .filter(isBottomShortcutChoice)
    .map((id) => DESTINATIONS[id])
    .filter((d) => isVisible(d, opts));
  const centre = libraryIndex(others.length);
  return [
    ...others.slice(0, centre),
    DESTINATIONS.library,
    ...others.slice(centre),
  ];
};

// Destinations the user may pin to the bottom bar, gated to what's currently
//  visible (admin, social). Used by the settings config UI.
export const resolveShortcutChoices = (opts: GateOptions): Destination[] =>
  BOTTOM_SHORTCUT_CHOICES.map((id) => DESTINATIONS[id]).filter((d) =>
    isVisible(d, opts),
  );

/** The domains the Library tab opens, in the user's display order. */
export function resolveLibraryDomains(
  opts: Pick<GateOptions, "isDomainEnabled">,
): Destination[] {
  return byDomainOrder(
    Object.values(DESTINATIONS).filter(
      (d) => d.domain && !d.comingSoon && opts.isDomainEnabled(d.domain),
    ),
  );
}

// These exist nowhere else on a phone, so they show here whenever the bar
//  doesn't carry them. The other destinations always show.
const ONLY_WHEN_OFF_THE_BAR: readonly NavId[] = ["home", "search"];

// Menu sheet groups with their visible destinations.
export function resolveMenuGroups(
  opts: GateOptions,
  barIds: readonly string[] = [],
): { label: string; items: Destination[] }[] {
  return MENU_GROUPS.map((g) => ({
    label: g.label,
    items: g.ids
      .map((id) => DESTINATIONS[id])
      .filter((d) => isVisible(d, opts))
      .filter(
        (d) => !ONLY_WHEN_OFF_THE_BAR.includes(d.id) || !barIds.includes(d.id),
      ),
  })).filter((g) => g.items.length > 0);
}

/**
 * Whether a phone opens this page straight from a tab (the bar, the Library
 * fan, the edge tab): there is nothing behind it to go back to.
 */
export function isPhoneTabRoot(
  path: string,
  shortcuts: readonly string[],
): boolean {
  if (path === "/app/notifications" || path === "/app/messages") return true;
  return Object.values(DESTINATIONS).some(
    (destination) =>
      (destination.domain !== undefined ||
        shortcuts.includes(destination.id)) &&
      destination.href === path,
  );
}

export function profileHref(): string {
  return appConfig.socialEnabled ? "/app/profile" : "/app/settings";
}

/**
 * A tab touched again on its own page goes back to the top, as in any Android
 * app, without reloading. With filters in the URL it stays a normal link,
 * which clears them.
 */
export function scrollUpOnReselect(
  event: MouseEvent,
  href: string,
  current: Pick<URL, "pathname" | "search">,
): void {
  if (current.pathname !== href || current.search) return;
  event.preventDefault();
  scrollTo({ top: 0 });
}
