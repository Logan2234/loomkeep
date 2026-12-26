import type { HomeQuickLinkBody } from "#lib/api/generated/contracts.js";
import { DOMAINS } from "#lib/constants/domains.js";
import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import { Domain } from "@loomkeep/shared/enums";
import { linkIcon } from "./link-icons";
import type { HomeGate } from "./widgets";

interface AppDestination {
  id: string;
  href: string;
  label: () => string;
  icon: IconName;
  /** Reachable while one of these domains is on. */
  domains?: Domain[];
  social?: boolean;
  gamification?: boolean;
  chat?: boolean;
  adminOnly?: boolean;
}

const sagasOf = (domain: string) => `${m.media_view_sagas()} (${domain})`;

// Every screen a quick link can point to, in the order the settings list them.
// The ids are stored in the user's layout: rename one and the saved links to
// it silently disappear.
const APP_DESTINATIONS: AppDestination[] = [
  {
    id: "profile",
    href: "/app/profile",
    label: () => m.home_sidebar_my_account(),
    icon: "user",
  },
  {
    id: "stats",
    href: "/app/stats",
    label: () => m.common_stats(),
    icon: "stats",
  },
  {
    id: "lists",
    href: "/app/lists",
    label: () => m.lists_title(),
    icon: "list",
  },
  {
    id: "reviews",
    href: "/app/reviews",
    label: () => m.home_sidebar_my_reviews(),
    icon: "star",
  },
  {
    id: "feed",
    href: "/app/feed",
    label: () => m.common_activity_feed(),
    icon: "activity",
    social: true,
  },
  {
    id: "help",
    href: "/app/settings/help",
    label: () => `${m.common_help()} & ${m.common_feedback()}`,
    icon: "question",
  },
  {
    id: "settings",
    href: "/app/settings",
    label: () => m.common_settings(),
    icon: "gear",
  },
  {
    id: "search",
    href: "/app/search",
    label: () => m.common_search(),
    icon: "search",
  },
  {
    id: "media",
    href: DOMAINS.MEDIA.href,
    label: () => DOMAINS.MEDIA.label,
    icon: DOMAINS.MEDIA.icon,
    domains: [Domain.MEDIA],
  },
  {
    id: "games",
    href: DOMAINS.GAMES.href,
    label: () => DOMAINS.GAMES.label,
    icon: DOMAINS.GAMES.icon,
    domains: [Domain.GAMES],
  },
  {
    id: "books",
    href: DOMAINS.BOOKS.href,
    label: () => DOMAINS.BOOKS.label,
    icon: DOMAINS.BOOKS.icon,
    domains: [Domain.BOOKS],
  },
  {
    id: "music",
    href: DOMAINS.MUSIC.href,
    label: () => DOMAINS.MUSIC.label,
    icon: DOMAINS.MUSIC.icon,
    domains: [Domain.MUSIC],
  },
  {
    id: "podcasts",
    href: DOMAINS.PODCASTS.href,
    label: () => DOMAINS.PODCASTS.label,
    icon: DOMAINS.PODCASTS.icon,
    domains: [Domain.PODCASTS],
  },
  {
    id: "media-sagas",
    href: `${DOMAINS.MEDIA.href}?vue=sagas`,
    label: () => sagasOf(DOMAINS.MEDIA.label),
    icon: "wall",
    domains: [Domain.MEDIA],
  },
  {
    id: "games-sagas",
    href: `${DOMAINS.GAMES.href}?vue=sagas`,
    label: () => sagasOf(DOMAINS.GAMES.label),
    icon: "wall",
    domains: [Domain.GAMES],
  },
  {
    id: "books-sagas",
    href: `${DOMAINS.BOOKS.href}?vue=sagas`,
    label: () => sagasOf(DOMAINS.BOOKS.label),
    icon: "wall",
    domains: [Domain.BOOKS],
  },
  {
    id: "calendar",
    href: "/app/calendar",
    label: () => m.common_calendar(),
    icon: "calendar",
    domains: [Domain.MEDIA, Domain.GAMES],
  },
  {
    id: "leaderboard",
    href: "/app/leaderboard",
    label: () => m.gamification_leaderboard_title(),
    icon: "crown",
    social: true,
    gamification: true,
  },
  {
    id: "achievements",
    href: "/app/achievements",
    label: () => m.gamification_my_achievements(),
    icon: "trophy",
    gamification: true,
  },
  {
    id: "messages",
    href: "/app/messages",
    label: () => m.chat_title(),
    icon: "message",
    chat: true,
  },
  {
    id: "notifications",
    href: "/app/notifications",
    label: () => m.common_notifications(),
    icon: "bell",
  },
  {
    id: "starter",
    href: "/app/starter",
    label: () => m.starter_title(),
    icon: "sparkles",
  },
  {
    id: "import",
    href: "/app/settings/import",
    label: () => m.common_import(),
    icon: "download",
  },
  {
    id: "export",
    href: "/app/settings/export",
    label: () => m.common_export(),
    icon: "archive",
  },
  {
    id: "appearance",
    href: "/app/settings/appearance",
    label: () => m.settings_appearance_title(),
    icon: "sun",
  },
  {
    id: "domains",
    href: "/app/settings/domains",
    label: () => m.common_domains(),
    icon: "sliders",
  },
  {
    id: "privacy",
    href: "/app/settings/privacy",
    label: () => m.settings_profile_visibility(),
    icon: "eye",
  },
  {
    id: "streaming",
    href: "/app/settings/streaming",
    label: () => m.settings_streaming_title(),
    icon: "tv",
    domains: [Domain.MEDIA, Domain.MUSIC],
  },
  {
    id: "communications",
    href: "/app/settings/communications",
    label: () => m.settings_section_communications(),
    icon: "mail",
  },
  {
    id: "integrations",
    href: "/app/settings/integrations",
    label: () => m.settings_integrations_title(),
    icon: "key",
  },
  {
    id: "admin",
    href: "/app/admin",
    label: () => m.common_admin(),
    icon: "shield",
    adminOnly: true,
  },
];

/** The links a new quick-links widget starts with — the old home sidebar's. */
export const DEFAULT_QUICK_LINKS: HomeQuickLinkBody[] = [
  "profile",
  "stats",
  "lists",
  "reviews",
  "feed",
  "help",
  "settings",
].map((id) => ({ kind: "app", id }));

const isReachable = (d: AppDestination, gate: HomeGate): boolean =>
  (!d.domains || d.domains.some(gate.isDomainEnabled)) &&
  (!d.social || gate.socialEnabled) &&
  (!d.gamification || gate.gamificationEnabled) &&
  (!d.chat || gate.chatEnabled) &&
  (!d.adminOnly || gate.isAdmin);

/** App screens a quick link may point to right now. */
export const appDestinations = (gate: HomeGate): AppDestination[] =>
  APP_DESTINATIONS.filter((d) => isReachable(d, gate));

interface ResolvedQuickLink {
  key: string;
  href: string;
  label: string;
  icon: IconName;
  /** Drawn instead of the icon, when the link was given one. */
  emoji?: string;
  external: boolean;
}

// A stored address is only ever rendered as an href when it's http(s) — the
// API checks it too, this keeps a hand-edited row from becoming a script link.
export const isWebAddress = (url: string | undefined): url is string =>
  !!url && /^https?:\/\/[^\s]+$/i.test(url);

/**
 * What was typed as a web address, whether or not it says http; null for
 * anything else, a word being the name of a page.
 */
export function webAddress(typed: string): string | null {
  const text = typed.trim();
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!isWebAddress(url) || !URL.canParse(url)) return null;
  // The API refuses a name without a dot ("localhost").
  return /[^.]\.[^.]/.test(new URL(url).hostname) ? url : null;
}

/**
 * What a stored link points to, gated or not — null when it can't point
 * anywhere (an unknown screen, an address that isn't http(s)).
 */
export function describeQuickLink(
  link: HomeQuickLinkBody,
  index: number,
): (ResolvedQuickLink & { reachable: (gate: HomeGate) => boolean }) | null {
  if (link.kind === "url") {
    if (!isWebAddress(link.url) || !link.label) return null;
    return {
      key: `url-${index}`,
      href: link.url,
      label: link.label,
      ...linkIcon(link.icon),
      external: true,
      reachable: () => true,
    };
  }

  const destination = APP_DESTINATIONS.find((d) => d.id === link.id);
  if (!destination) return null;
  return {
    key: destination.id,
    href: destination.href,
    label: destination.label(),
    icon: destination.icon,
    external: false,
    reachable: (gate) => isReachable(destination, gate),
  };
}

/**
 * Stored links to what the widget renders: unknown or gated-out screens are
 * dropped, like a disabled domain's shortcut in the mobile bar.
 */
export function resolveQuickLinks(
  links: readonly HomeQuickLinkBody[],
  gate: HomeGate,
): ResolvedQuickLink[] {
  return links.flatMap((link, index) => {
    const described = describeQuickLink(link, index);
    if (!described || !described.reachable(gate)) return [];
    const { key, href, label, icon, emoji, external } = described;
    return [{ key, href, label, icon, emoji, external }];
  });
}
