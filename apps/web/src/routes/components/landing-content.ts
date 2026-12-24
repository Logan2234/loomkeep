import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@loomkeep/shared/contracts";

// What both landing pages say: the V1 (LandingV1.svelte) and the V2.

export type Salle =
  "video" | "games" | "books" | "music" | "podcasts" | "boardgames" | "manga";

export const SALLES: {
  id: Salle;
  label: () => string;
  detail: () => string;
  /** Where the titles come from; none yet for a planned domain. */
  catalog: string | null;
  color: string | null;
  shipped: boolean;
  /** Shipped, but not finished: never sold as the equal of the others. */
  earlyAccess?: boolean;
}[] = [
  {
    id: "video",
    label: m.landing_salle_video_label,
    detail: m.landing_salle_video_detail,
    catalog: "TMDB",
    color: "var(--stat-media)",
    shipped: true,
  },
  {
    id: "games",
    label: m.common_Games,
    detail: m.landing_salle_games_detail,
    catalog: "IGDB",
    color: "var(--stat-games)",
    shipped: true,
  },
  {
    id: "books",
    label: m.common_Books,
    detail: m.landing_salle_books_detail,
    catalog: "Open Library",
    color: "var(--stat-books)",
    shipped: true,
  },
  {
    id: "music",
    label: m.common_albums,
    detail: m.landing_salle_music_detail,
    catalog: "MusicBrainz",
    color: "var(--stat-music)",
    shipped: true,
  },
  {
    id: "podcasts",
    label: m.common_Podcasts,
    detail: m.landing_salle_podcasts_detail,
    catalog: "Podcast Index",
    color: "var(--stat-podcasts)",
    shipped: true,
    earlyAccess: true,
  },
  {
    id: "boardgames",
    label: m.common_Boardgames,
    detail: m.landing_salle_boardgames_detail,
    catalog: null,
    color: null,
    shipped: false,
  },
];

interface Rival {
  name: string;
  full: Salle[];
  partial?: { salle: Salle; what: () => string };
  price: () => string;
  note: () => string;
  selfHost?: boolean;
  closed?: boolean;
}

export const RIVALS: Rival[] = [
  {
    name: "Trakt",
    full: ["video"],
    price: m.landing_rival_trakt_price,
    note: m.landing_rival_trakt_note,
  },
  {
    name: "Simkl",
    full: ["video"],
    price: m.landing_rival_simkl_price,
    note: m.landing_rival_simkl_note,
  },
  {
    name: "TV Time",
    full: ["video"],
    price: m.landing_rival_tvtime_price,
    note: m.landing_rival_tvtime_note,
    closed: true,
  },
  {
    name: "Letterboxd",
    full: [],
    partial: { salle: "video", what: m.landing_rival_letterboxd_what },
    price: m.landing_rival_letterboxd_price,
    note: m.landing_rival_letterboxd_note,
  },
  {
    name: "Serializd",
    full: [],
    partial: { salle: "video", what: m.landing_rival_serializd_what },
    price: m.landing_rival_serializd_price,
    note: m.landing_rival_serializd_note,
  },
  {
    name: "Backloggd",
    full: ["games"],
    price: m.landing_rival_backloggd_price,
    note: m.landing_rival_backloggd_note,
  },
  {
    name: "HowLongToBeat",
    full: [],
    partial: { salle: "games", what: m.landing_rival_hltb_what },
    price: m.landing_rival_hltb_price,
    note: m.landing_rival_hltb_note,
  },
  {
    name: "Goodreads",
    full: ["books"],
    price: m.landing_rival_goodreads_price,
    note: m.landing_rival_goodreads_note,
  },
  {
    name: "StoryGraph",
    full: ["books"],
    price: m.landing_rival_storygraph_price,
    note: m.landing_rival_storygraph_note,
  },
  {
    name: "Babelio",
    full: ["books"],
    price: m.landing_rival_babelio_price,
    note: m.landing_rival_babelio_note,
  },
  {
    name: "BookWyrm",
    full: ["books"],
    price: m.landing_rival_bookwyrm_price,
    note: m.landing_rival_bookwyrm_note,
    selfHost: true,
  },
  {
    name: "Last.fm",
    full: ["music"],
    price: m.landing_rival_lastfm_price,
    note: m.landing_rival_lastfm_note,
  },
  {
    name: "RateYourMusic",
    full: ["music"],
    price: m.landing_rival_rym_price,
    note: m.landing_rival_rym_note,
  },
  {
    name: "Discogs",
    full: [],
    partial: { salle: "music", what: m.landing_rival_discogs_what },
    price: m.landing_rival_discogs_price,
    note: m.landing_rival_discogs_note,
  },
  {
    name: "AntennaPod",
    full: ["podcasts"],
    price: m.landing_rival_antennapod_price,
    note: m.landing_rival_antennapod_note,
  },
  {
    name: "Podcast Addict",
    full: ["podcasts"],
    price: m.landing_rival_podcastaddict_price,
    note: m.landing_rival_podcastaddict_note,
  },
  {
    name: "BoardGameGeek",
    full: ["boardgames"],
    price: m.landing_rival_bgg_price,
    note: m.landing_rival_bgg_note,
  },
  {
    name: "BG Stats",
    full: ["boardgames"],
    price: m.landing_rival_bgstats_price,
    note: m.landing_rival_bgstats_note,
  },
  {
    name: "Ryot",
    full: ["video", "games", "books", "music", "podcasts"],
    price: m.landing_rival_ryot_price,
    note: m.landing_rival_ryot_note,
    selfHost: true,
  },
];

// The V2 announces manga too, and says who tracks them today.
export const SALLES_V2: typeof SALLES = [
  ...SALLES,
  {
    id: "manga",
    label: m.landing_salle_manga_label,
    detail: m.landing_salle_boardgames_detail,
    catalog: null,
    color: null,
    shipped: false,
  },
];

export const RIVALS_V2: Rival[] = [
  ...RIVALS,
  {
    name: "MyAnimeList",
    full: ["manga"],
    partial: { salle: "video", what: m.landing_rival_mal_what },
    price: m.landing_rival_mal_price,
    note: m.landing_rival_mal_note,
  },
];

export const SALLE_ICONS: Record<Salle, IconName> = {
  video: "tv",
  games: "gamepad",
  books: "book",
  music: "music",
  podcasts: "podcast",
  boardgames: "boardgame",
  manga: "manga",
};

/** The fewest apps covering a selection, counting only the ones ready to use. */
export function appsFor(
  picked: readonly Salle[],
  rivals: readonly Rival[] = RIVALS,
): { apps: Rival[]; uncovered: Salle[] } {
  const eligible = rivals.filter((r) => !r.selfHost && !r.closed);
  const remaining = new Set(picked);
  const apps: Rival[] = [];

  while (remaining.size > 0) {
    let best: Rival | null = null;
    let bestGain = 0;

    for (const rival of eligible) {
      const gain = rival.full.filter((s) => remaining.has(s)).length;

      if (gain > bestGain) {
        best = rival;
        bestGain = gain;
      }
    }

    if (!best) break;
    apps.push(best);
    for (const salle of best.full) remaining.delete(salle);
  }

  return { apps, uncovered: [...remaining] };
}

export const IMPORTS_DONE: {
  name: string;
  what: () => string;
  note?: () => string;
}[] = [
  {
    name: "TV Time",
    what: m.landing_import_done_tvtime_what,
    note: m.landing_import_done_tvtime_note,
  },
  { name: "Trakt", what: m.landing_import_done_trakt_what },
  { name: "Simkl", what: m.landing_import_done_simkl_what },
  { name: "MyAnimeList", what: m.landing_import_done_myanimelist_what },
  { name: "Steam", what: m.landing_import_done_steam_what },
  { name: "Goodreads", what: m.landing_import_done_goodreads_what },
  { name: "StoryGraph", what: m.landing_import_done_storygraph_what },
  { name: "Babelio", what: m.landing_import_done_babelio_what },
  { name: "Letterboxd", what: m.landing_import_done_letterboxd_what },
  { name: "IMDb", what: m.landing_import_done_imdb_what },
  { name: "TMDB", what: m.landing_import_done_tmdb_what },
  { name: "ListenBrainz", what: m.landing_import_done_listenbrainz_what },
  { name: "OPML", what: m.landing_import_done_opml_what },
];

export const IMPORTS_TODO: { name: string; what: () => string }[] = [
  { name: "Serializd", what: m.landing_import_todo_serializd_what },
  { name: "Last.fm", what: m.landing_import_todo_lastfm_what },
  { name: "RateYourMusic", what: m.landing_import_todo_rym_what },
  { name: "Discogs", what: m.landing_import_todo_discogs_what },
  { name: "Hardcover", what: m.landing_import_todo_hardcover_what },
  { name: "Calibre", what: m.landing_import_todo_calibre_what },
  { name: "Libib", what: m.common_library },
  { name: "BoardGameGeek", what: m.landing_import_todo_bgg_what },
];

export const MOBILE_FEATURES: {
  icon: IconName;
  name: () => string;
  what: () => string;
}[] = [
  {
    icon: "bell",
    name: m.common_notifications,
    what: m.landing_mobile_push_what,
  },
  {
    icon: "camera",
    name: m.landing_mobile_scan_name,
    what: m.landing_mobile_scan_what,
  },
  {
    icon: "share",
    name: m.landing_mobile_share_name,
    what: m.landing_mobile_share_what,
  },
  {
    icon: "link",
    name: m.landing_mobile_links_name,
    what: m.landing_mobile_links_what,
  },
];

export const FAQ: {
  id: string;
  question: () => string;
  answer: () => string;
}[] = [
  {
    id: "solo",
    question: m.landing_faq_q_solo,
    answer: m.landing_faq_a_solo,
  },
  {
    id: "import",
    question: m.landing_faq_q_import,
    answer: () => m.landing_faq_a_import({ count: IMPORTS_DONE.length }),
  },
  {
    id: "free",
    question: m.landing_faq_q_free,
    answer: m.landing_faq_a_free,
  },
  {
    id: "server",
    question: m.landing_faq_q_server,
    answer: m.landing_faq_a_server,
  },
  {
    id: "phone",
    question: m.landing_faq_q_phone,
    answer: m.landing_faq_a_phone,
  },
  {
    id: "delete",
    question: m.landing_faq_q_delete,
    answer: () => m.landing_faq_a_delete({ days: ACCOUNT_DELETION_GRACE_DAYS }),
  },
];
