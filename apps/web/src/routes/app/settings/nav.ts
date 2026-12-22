import { type FeatureBadgeKey } from "#lib/shell/feature-badges.js";
// The settings information architecture, in one place: five groups, one
// route per section. The old single page kept a parallel `SECTIONS` array
// next to the markup that rendered it; here the same array drives the rail,
// the mobile index, the search and the legacy-anchor redirects, so a new
// section is added once.
import { IMPORTS_DEFINITION } from "#lib/constants/import-sources.js";

import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { chatBubbleSettingShown } from "#lib/shell/corner-launchers.svelte.js";
import { isHostedInstance } from "#lib/shell/hosted.js";
import type { IconName } from "#lib/types/icon-name.js";
import { Domain } from "@loomkeep/shared/enums";

/**
 * Below this many unused recovery codes, running out stops being a detail of
 * the 2FA screen and becomes an account-level warning — the settings layout
 * shows a banner on every section, not just the one you have to scroll to.
 */
export const RECOVERY_CODES_LOW_THRESHOLD = 2;
/** One searchable control inside a section — a row, a toggle, a field. */
interface SettingsEntryDef {
  /**
   * DOM id of the control's row, so a search result can land on it rather
   * than on the top of its section. Paired with `flashAnchor`, which brings
   * it into view and flashes it once on arrival.
   */
  id: string;
  label: string;
  /** Only shown on a phone's layout: the bottom bar exists nowhere else. */
  compactOnly?: boolean;
  /** Left out of search while the member keeps this domain off. */
  domain?: Domain;
  /** Left out of search where this instance doesn't show the control. */
  shown?: () => boolean;
  /**
   * Terms a user might type for this control that its label doesn't contain:
   * synonyms, the English word for a French label, the brand name of a
   * provider. Matching is accent- and case-insensitive.
   */
  keywords: string[];
}
export interface SettingsSectionDef {
  /** Route segment under `/app/settings`. */
  slug: string;
  label: string;
  icon: IconName;
  // Under the title, only when it says what the page itself doesn't: a
  // rule, a side effect. Never a rephrasing of the title.
  description?: string;
  keywords: string[];
  entries: SettingsEntryDef[];
  /** Hidden when the deployment runs with social off. */
  social?: boolean;
  /** Left to administrators on a self-hosted instance. */
  selfHostAdminOnly?: boolean;
  /** Hidden while the member keeps all of these domains off. */
  domains?: Domain[];
  newBadgeKey?: FeatureBadgeKey;
  /** Styled as destructive in the rail and on the index. */
  danger?: boolean;
  /**
   * Set on a sub-page: it has its own route and search entry, but is reached
   * from its parent section instead of the rail, the index and Alt+N.
   */
  parent?: string;
  /** The `#anchor` this section answered on before it had its own route. */
  legacyHash?: string;
}
export interface SettingsGroupDef {
  id: string;
  label: string;
  sections: SettingsSectionDef[];
}
export const SETTINGS_GROUPS: SettingsGroupDef[] = [
  {
    id: "account",
    get label() {
      return m.common_account();
    },
    sections: [
      {
        slug: "security",
        get label() {
          return m.settings_nav_identifiers();
        },
        icon: "shield",
        get description() {
          return m.settings_identifiers_description();
        },
        keywords: ["securite", "security", "compte", "account", "login"],
        legacyHash: "securite",
        entries: [
          {
            id: "username",
            get label() {
              return m.common_username();
            },
            keywords: ["pseudo", "handle", "identifiant"],
          },
          {
            id: "email",
            get label() {
              return m.common_email();
            },
            keywords: ["mail", "adresse", "verification"],
          },
          {
            id: "password",
            get label() {
              return m.common_password();
            },
            keywords: ["password", "mot de passe", "motdepasse"],
          },
        ],
      },
      {
        slug: "two-factor-authentication",
        get label() {
          return m.settings_section_mfa();
        },
        icon: "lock",
        keywords: ["2fa", "mfa", "totp", "otp", "authenticator"],
        legacyHash: "mfa",
        entries: [
          {
            id: "mfa-totp",
            get label() {
              return m.auth_mfa_totp_label();
            },
            keywords: [
              "totp",
              "authenticator",
              "aegis",
              "google",
              "authenticator app",
              "verification method",
            ],
          },
          {
            id: "mfa-email",
            get label() {
              return m.auth_mfa_email_label();
            },
            keywords: ["code", "otp", "email verification", "one time code"],
          },
          {
            id: "mfa-webauthn",
            get label() {
              return m.common_security_key();
            },
            keywords: [
              "webauthn",
              "passkey",
              "yubikey",
              "biometrie",
              "biometric",
              "security key",
              "physical key",
            ],
          },
          {
            id: "mfa-passwordless",
            get label() {
              return m.settings_mfa_passwordless_label();
            },
            keywords: [
              "passwordless",
              "sans mot de passe",
              "password free",
              "sign in without password",
            ],
          },
          {
            id: "mfa-recovery",
            get label() {
              return m.settings_mfa_recovery_title();
            },
            keywords: ["recovery", "secours", "backup", "restore", "codes"],
          },
        ],
      },
      {
        slug: "integrations",
        get label() {
          return m.settings_integrations_title();
        },
        icon: "key",
        keywords: ["api", "token", "jeton", "integration", "script"],
        entries: [
          {
            id: "api-keys",
            get label() {
              return m.settings_api_keys_title();
            },
            keywords: ["api key", "cle", "token", "bearer"],
          },
          {
            id: "subscription-links",
            get label() {
              return m.settings_subscription_links_title();
            },
            keywords: [
              "ics",
              "calendrier",
              "calendar",
              "atom",
              "rss",
              "flux",
              "radarr",
              "sonarr",
              "lidarr",
            ],
          },
        ],
      },
      {
        slug: "delete-account",
        get label() {
          return m.settings_delete_account_button();
        },
        icon: "trash",
        keywords: ["danger", "delete", "supprimer", "rgpd", "fermer"],
        danger: true,
        legacyHash: "danger",
        entries: [],
      },
    ],
  },
  {
    id: "privacy",
    get label() {
      return m.common_privacy();
    },
    sections: [
      {
        slug: "privacy",
        get label() {
          return m.settings_profile_visibility();
        },
        icon: "eye",
        keywords: ["privacy", "public", "prive", "fantome", "ghost"],
        social: true,
        legacyHash: "confidentialite",
        entries: [
          {
            id: "profile-access",
            get label() {
              return m.settings_privacy_profile_label();
            },
            keywords: [
              "profile access",
              "public",
              "private",
              "friends",
              "nobody",
              "ghost",
              "visibility",
            ],
          },
          {
            id: "member-search",
            get label() {
              return m.settings_privacy_discoverable();
            },
            keywords: [
              "recherche",
              "trouver",
              "membres",
              "suggestions",
              "search",
              "find",
              "members",
              "discoverable",
            ],
          },
          {
            id: "review-visibility",
            get label() {
              return m.settings_privacy_default_reviews();
            },
            keywords: [
              "avis",
              "notes",
              "reviews",
              "visibilite",
              "portee",
              "default visibility",
              "new reviews",
              "friends",
              "public",
            ],
          },
          {
            id: "list-visibility",
            get label() {
              return m.settings_privacy_default_lists();
            },
            keywords: [
              "listes",
              "lists",
              "visibilite",
              "default visibility",
              "new lists",
              "private",
              "friends",
              "public",
            ],
          },
          {
            id: "hide-progression",
            get label() {
              return m.settings_hide_progression();
            },
            keywords: [
              "progression",
              "avancement",
              "masquer",
              "xp",
              "level",
              "rank",
            ],
          },
          {
            id: "chat-presence",
            get label() {
              return m.settings_chat_presence();
            },
            keywords: ["messages", "chat", "en ligne", "online", "presence"],
          },
          {
            id: "chat-read-receipts",
            get label() {
              return m.settings_chat_read_receipts();
            },
            keywords: ["messages", "chat", "vu", "lu", "read", "seen"],
          },
          {
            id: "chat-share-providers",
            get label() {
              return m.settings_chat_share_providers();
            },
            keywords: [
              "messages",
              "chat",
              "where",
              "streaming",
              "plateformes",
              "abonnements",
              "netflix",
            ],
          },
        ],
      },
      {
        slug: "content",
        get label() {
          return m.settings_section_content();
        },
        icon: "eye-off",
        keywords: ["contenu", "content", "age"],
        legacyHash: "contenu",
        entries: [
          {
            id: "birthdate",
            get label() {
              return m.common_birthdate();
            },
            keywords: ["naissance", "birthday", "age", "date"],
          },
          {
            id: "adult-content",
            get label() {
              return m.settings_adult_content_label();
            },
            keywords: ["adulte", "adult", "18", "nsfw", "hentai"],
          },
          {
            id: "spoiler-sensitivity",
            get label() {
              return m.settings_spoiler_sensitivity_label();
            },
            keywords: [
              "spoiler",
              "spoilers",
              "reveal",
              "reveler",
              "masquer",
              "hide",
              "reviews",
              "comments",
              "commentaires",
            ],
          },
        ],
      },
      {
        slug: "blocked-users",
        get label() {
          return m.settings_blocked_users_title();
        },
        icon: "users",
        keywords: [
          "blocked",
          "block",
          "bloquer",
          "debloquer",
          "unblock",
          "mute",
          "muted",
          "masqué",
          "masques",
        ],
        social: true,
        entries: [
          {
            id: "blocked-users-list",
            get label() {
              return m.settings_blocked_users_title();
            },
            keywords: [
              "blocked",
              "block",
              "blocked accounts",
              "mute",
              "muted",
              "masqué",
              "masques",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "app",
    get label() {
      return m.settings_nav_group_app();
    },
    sections: [
      {
        slug: "appearance",
        get label() {
          return m.settings_appearance_title();
        },
        icon: "sun",
        keywords: ["apparence", "appearance", "ui"],
        legacyHash: "apparence",
        entries: [
          {
            id: "home-layout",
            get label() {
              return m.settings_home_layout_title();
            },
            keywords: [
              "accueil",
              "home",
              "dashboard",
              "tableau de bord",
              "widgets",
              "grille",
              "grid",
              "disposition",
              "layout",
              "liens rapides",
              "quick links",
            ],
          },
          {
            id: "theme",
            get label() {
              return m.common_theme();
            },
            keywords: ["theme", "sombre", "clair", "dark", "light", "mode"],
          },
          {
            id: "language",
            get label() {
              return m.common_language();
            },
            keywords: [
              "langue",
              "language",
              "francais",
              "english",
              "locale",
              "french",
            ],
          },
          {
            id: "accessibility",
            get label() {
              return m.settings_accessibility_title();
            },
            keywords: [
              "accessibility",
              "accessibilite",
              "reduced motion",
              "motion",
              "contrast",
              "high contrast",
              "density",
              "compact",
              "comfortable",
            ],
          },
          {
            id: "nav-style",
            get label() {
              return m.settings_nav_style_label();
            },
            keywords: [
              "navigation",
              "rail",
              "marquee",
              "dock",
              "program",
              "sidebar",
              "compact",
            ],
          },
          {
            id: "chat-bubble",
            get label() {
              return m.settings_chat_bubble();
            },
            shown: chatBubbleSettingShown,
            keywords: ["messages", "chat", "bulle", "bubble", "bouton"],
          },
          {
            id: "mobile-nav",
            get label() {
              return m.settings_mobile_nav_bar_label();
            },
            compactOnly: true,
            keywords: [
              "raccourcis",
              "shortcuts",
              "barre",
              "mobile",
              "bottom bar",
              "home",
              "search",
              "library",
              "bibliotheque",
              "calendar",
              "stats",
              "leaderboard",
              "feed",
              "profile",
              "settings",
              "admin",
            ],
          },
        ],
      },
      {
        slug: "domains",
        get label() {
          return m.common_domains();
        },
        icon: "library",
        get description() {
          return m.settings_domains_description();
        },
        keywords: [
          "domaines",
          "domains",
          "series",
          "films",
          "jeux",
          "livres",
          "musique",
        ],
        legacyHash: "domaines",
        entries: [
          {
            id: "domain-media",
            get label() {
              return m.common_Media();
            },
            keywords: ["video", "movies", "films", "series", "anime", "tv"],
          },
          {
            id: "domain-games",
            get label() {
              return m.common_Games();
            },
            keywords: ["games", "game", "gaming", "jeux"],
          },
          {
            id: "domain-books",
            get label() {
              return m.common_Books();
            },
            keywords: ["books", "book", "livres", "reading"],
          },
          {
            id: "domain-music",
            get label() {
              return m.common_Music();
            },
            keywords: ["music", "musique", "albums", "artists"],
          },
          {
            id: "domain-podcasts",
            get label() {
              return m.common_Podcasts();
            },
            keywords: ["podcast", "podcasts", "episodes"],
          },
          {
            id: "domain-boardgames",
            get label() {
              return m.common_Boardgames();
            },
            keywords: ["board game", "boardgames", "jeu de societe"],
          },
        ],
      },
      {
        slug: "streaming",
        get label() {
          return m.settings_streaming_title();
        },
        icon: "tv",
        get description() {
          return m.settings_streaming_description();
        },
        keywords: [
          "streaming",
          "services",
          "plateformes",
          "abonnements",
          "netflix",
          "ou regarder",
          "where to watch",
        ],
        domains: [Domain.MEDIA, Domain.MUSIC],
        entries: [
          {
            id: "streaming-region",
            get label() {
              return m.settings_streaming_region_label();
            },
            keywords: ["pays", "country", "region"],
            domain: Domain.MEDIA,
          },
          {
            id: "streaming-services",
            get label() {
              return m.settings_streaming_title();
            },
            keywords: ["netflix", "canal", "disney", "prime", "crunchyroll"],
            domain: Domain.MEDIA,
          },
          {
            id: "streaming-music",
            get label() {
              return m.settings_streaming_music_title();
            },
            keywords: ["musique", "spotify", "deezer", "apple music", "tidal"],
            domain: Domain.MUSIC,
          },
        ],
      },
      {
        slug: "communications",
        get label() {
          return m.settings_section_communications();
        },
        icon: "bell",
        keywords: ["notifications", "emails", "alertes", "cloche", "push"],
        legacyHash: "communications",
        entries: [
          {
            id: "timezone",
            get label() {
              return m.common_timezone();
            },
            keywords: ["fuseau", "timezone", "heure", "horaire", "utc"],
          },
          {
            id: "email-digest",
            get label() {
              return m.common_email();
            },
            keywords: [
              "resume",
              "digest",
              "episodes",
              "films",
              "jeux",
              "sorties",
              "rappel",
              "hebdo",
              "quotidien",
            ],
          },
          {
            id: "push",
            get label() {
              return m.common_push_notifications();
            },
            keywords: ["push", "alerte", "notification", "appareil"],
          },
          {
            id: "push-digest",
            get label() {
              return m.settings_communications_releases_title();
            },
            keywords: [
              "push",
              "episodes",
              "films",
              "jeux",
              "games",
              "movies",
              "sorties",
              "releases",
              "rappel",
              "reminder",
              "saga",
              "suite",
              "resume",
              "digest",
            ],
          },
          {
            id: "activity-alerts",
            get label() {
              return m.common_activity();
            },
            keywords: ["reponses", "mentions", "abonnes", "listes", "import"],
          },
          {
            id: "admin-alerts",
            get label() {
              return m.settings_communications_admin_title();
            },
            keywords: ["signalements", "taches", "quota", "inscription"],
          },
          {
            id: "newsletter",
            get label() {
              return m.common_newsletter();
            },
            keywords: ["newsletter", "nouveautes", "release"],
            shown: () => isHostedInstance(),
          },
        ],
      },
    ],
  },
  {
    id: "data",
    get label() {
      return m.settings_nav_group_data();
    },
    sections: [
      {
        slug: "import",
        get label() {
          return m.common_import();
        },
        icon: "download",
        keywords: [
          "import",
          "tv time",
          "trakt",
          "steam",
          "goodreads",
          "storygraph",
          "babelio",
          "myanimelist",
          "anilist",
          "simkl",
          "letterboxd",
          "tmdb",
          "kitsu",
          "librarything",
          "bookwyrm",
          "opml",
          "spotify",
          "boardgamegeek",
          "serializd",
          "last.fm",
          "rateyourmusic",
          "discogs",
          "listenbrainz",
          "hardcover",
          "calibre",
          "libib",
          "history",
          "historique",
          "past imports",
          "failed imports",
          "overwrite",
        ],
        legacyHash: "import",
        entries: [
          {
            id: "import-history",
            get label() {
              return m.settings_import_history_title();
            },
            keywords: [
              "history",
              "historique",
              "past imports",
              "failed imports",
              "overwrite",
            ],
          },
          ...Object.entries(IMPORTS_DEFINITION).map(([id, source]) => ({
            id: `import-source-${id}`,
            get label() {
              return source.label;
            },
            get keywords() {
              return [id, source.label, source.description];
            },
          })),
        ],
      },
      {
        slug: "export",
        get label() {
          return m.common_export();
        },
        icon: "archive",
        get description() {
          return m.settings_export_body();
        },
        keywords: ["export", "json", "csv", "telecharger", "download", "rgpd"],
        legacyHash: "export",
        entries: [
          {
            id: "export-json",
            get label() {
              return m.settings_export_json_title();
            },
            keywords: ["json", "full export", "backup", "data copy"],
          },
          {
            id: "export-csv",
            label: "CSV",
            keywords: [
              "csv",
              "media",
              "books",
              "games",
              "music",
              "spreadsheet",
            ],
          },
          {
            id: "export-services",
            get label() {
              return m.settings_export_services_title();
            },
            keywords: ["letterboxd", "goodreads", "storygraph", "migrate"],
          },
        ],
      },
    ],
  },
  {
    id: "loomkeep",
    get label() {
      return m.common_loomkeep();
    },
    sections: [
      {
        slug: "help",
        get label() {
          return `${m.common_help()} & ${m.common_feedback()}`;
        },
        icon: "question",
        keywords: [
          "aide",
          "help",
          "bug",
          "idee",
          "roadmap",
          "changelog",
          "documentation",
          "faq",
        ],
        legacyHash: "aide",
        entries: [
          {
            id: "help-idea",
            get label() {
              return m.common_suggest_idea();
            },
            keywords: ["feature", "idee"],
          },
          {
            id: "help-bug",
            get label() {
              return m.common_report_bug();
            },
            keywords: ["bug", "probleme"],
          },
          {
            id: "help-roadmap",
            get label() {
              return m.settings_help_roadmap();
            },
            keywords: ["roadmap"],
          },
          {
            id: "help-changelog",
            get label() {
              return m.settings_help_changelog();
            },
            keywords: ["changelog"],
          },
          {
            id: "help-docs",
            get label() {
              return m.settings_help_docs();
            },
            keywords: ["documentation", "docs", "guide", "api", "self-host"],
          },
          {
            id: "help-faq",
            get label() {
              return m.settings_help_faq();
            },
            keywords: ["faq", "questions"],
          },
          {
            id: "help-status",
            get label() {
              return m.settings_help_status();
            },
            keywords: ["status", "statut", "uptime", "panne", "outage"],
            shown: () => isHostedInstance(),
          },
          {
            id: "help-contact",
            get label() {
              return m.settings_help_contact_admin();
            },
            keywords: ["admin", "administrateur", "contact", "email"],
            shown: () => !isHostedInstance() && !!appConfig.supportEmail,
          },
          {
            id: "help-chat",
            get label() {
              return m.settings_help_chat_title();
            },
            keywords: ["chat", "developer", "message", "contact"],
          },
          {
            id: "feedback-widget",
            get label() {
              return m.settings_feedback_widget();
            },
            keywords: ["avis", "feedback", "quackback", "bouton", "launcher"],
          },
          {
            id: "help-onboarding",
            get label() {
              return m.settings_help_onboarding_title();
            },
            keywords: [
              "onboarding",
              "bienvenue",
              "welcome",
              "tutoriel",
              "tour",
            ],
          },
          {
            id: "help-shortcuts",
            get label() {
              return m.settings_shortcuts_title();
            },
            keywords: [
              "shortcuts",
              "raccourcis",
              "clavier",
              "keyboard",
              "hotkeys",
              "alt",
              "cmd",
              "ctrl",
            ],
          },
        ],
      },
      {
        slug: "support",
        get label() {
          return m.settings_section_support();
        },
        icon: "sparkles",
        get description() {
          return isHostedInstance()
            ? m.settings_support_body()
            : m.settings_support_project_body();
        },
        selfHostAdminOnly: true,
        keywords: [
          "don",
          "donate",
          "soutien",
          "support",
          "tip",
          "ko-fi",
          "buy me a coffee",
          "liberapay",
          "github sponsors",
        ],
        legacyHash: "soutien",
        entries: [
          {
            id: "support-kofi",
            label: "Ko-fi",
            keywords: ["kofi", "coffee", "one-time donation"],
          },
          {
            id: "support-bmc",
            label: "Buy Me a Coffee",
            keywords: ["bmc", "coffee", "one-time donation"],
          },
          {
            id: "support-liberapay",
            label: "Liberapay",
            keywords: ["recurring donation", "monthly support"],
          },
          {
            id: "support-github",
            label: "GitHub Sponsors",
            keywords: ["github", "recurring donation", "monthly support"],
          },
        ],
      },
      {
        slug: "data-sources",
        get label() {
          return m.settings_datasources_title();
        },
        icon: "database",
        get description() {
          return m.settings_datasources_body();
        },
        keywords: [
          "sources",
          "tmdb",
          "igdb",
          "open library",
          "musicbrainz",
          "omdb",
          "licences",
        ],
        legacyHash: "sources-donnees",
        entries: [
          {
            id: "datasource-tmdb",
            label: "TMDB",
            keywords: ["movies", "series", "anime"],
          },
          {
            id: "datasource-omdb",
            label: "OMDb",
            keywords: ["imdb", "ratings"],
          },
          { id: "datasource-igdb", label: "IGDB", keywords: ["games"] },
          {
            id: "datasource-open-library",
            label: "Open Library",
            keywords: ["books", "internet archive"],
          },
          {
            id: "datasource-musicbrainz",
            label: "MusicBrainz",
            keywords: ["music", "albums", "artists"],
          },
        ],
      },
    ],
  },
];
/** Sections with their own rail entry, in rail order (also what Alt+N counts). */
export const SETTINGS_SECTIONS: SettingsSectionDef[] = SETTINGS_GROUPS.flatMap(
  (group) => group.sections,
);

/** Pages nested under a section, reached from it rather than from the rail. */
const SETTINGS_SUBPAGES: SettingsSectionDef[] = [
  {
    slug: "export/what-we-know",
    get label() {
      return m.settings_data_overview_title();
    },
    icon: "eye",
    get description() {
      return m.settings_data_overview_subtitle();
    },
    parent: "export",
    newBadgeKey: "data-overview",
    keywords: [
      "donnees",
      "data",
      "rgpd",
      "gdpr",
      "confidentialite",
      "privacy",
      "retention",
      "conservation",
      "admin",
    ],
    entries: [],
  },
  {
    slug: "security/devices",
    get label() {
      return m.settings_sessions_title();
    },
    icon: "monitor",
    parent: "security",
    keywords: ["sessions", "devices", "deconnecter", "logout"],
    entries: [
      {
        id: "sessions-revoke-all",
        get label() {
          return m.settings_sessions_disconnect_all();
        },
        keywords: ["revoke", "deconnexion"],
      },
    ],
  },
  {
    slug: "security/activity",
    get label() {
      return m.settings_activity_title();
    },
    icon: "activity",
    get description() {
      return m.settings_activity_subtitle();
    },
    parent: "security",
    keywords: [
      "activite",
      "activity",
      "historique",
      "history",
      "journal",
      "log",
      "connexions",
      "ip",
      "securite",
    ],
    entries: [],
  },
];

/** Everything the search can land on: the sections and their sub-pages. */
export const SETTINGS_SEARCHABLE: SettingsSectionDef[] = [
  ...SETTINGS_SECTIONS,
  ...SETTINGS_SUBPAGES,
];

export function sectionHref(slug: string): string {
  return `/app/settings/${slug}`;
}

export function findSection(slug: string): SettingsSectionDef | undefined {
  return SETTINGS_SEARCHABLE.find((section) => section.slug === slug);
}

/**
 * `#anchor` → route, for the links the single-page settings left behind:
 * verification emails, digest footers and the home screen all still point at
 * `/app/settings#aide`, and those are already out in inboxes.
 */
export const LEGACY_HASH_ROUTES: Record<string, string> = Object.fromEntries(
  SETTINGS_SECTIONS.filter((section) => section.legacyHash).map((section) => [
    section.legacyHash as string,
    sectionHref(section.slug),
  ]),
);
