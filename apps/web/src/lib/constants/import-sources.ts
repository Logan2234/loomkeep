import { DOCS_URL } from "#lib/constants/external-links.js";
import { m } from "#lib/paraglide/messages.js";
import type { ImportSourceDescriptor } from "#lib/types/import-descriptor.js";
import type { ProviderBrandKey } from "#lib/work/provider-brands.js";
import {
  IMPORT_SOURCE_NAMES,
  type ImportSource,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";

/** The brand mark of each import source that has one (the others fall back to their domain's icon). */
export const IMPORT_SOURCE_BRANDS: Partial<
  Record<ImportSource, ProviderBrandKey>
> = {
  tvtime: "tvtime",
  trakt: "trakt",
  letterboxd: "letterboxd",
  myanimelist: "myanimelist",
  anilist: "anilist",
  simkl: "simkl",
  tmdb: "tmdb",
  steam: "steam",
  storygraph: "storygraph",
  goodreads: "goodreads",
  babelio: "babelio",
};

export const IMPORTS_DEFINITION = {
  tvtime: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.tvtime,
    get description() {
      return m.import_source_tvtime_description();
    },
    href: "/app/settings/import/tvtime",
    input: { type: "zip", accept: ".zip" },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
    guide: `${DOCS_URL}/guide/imports/tv-time/`,
  },
  trakt: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.trakt,
    get description() {
      return m.import_source_trakt_description();
    },
    href: "/app/settings/import/trakt",
    input: { type: "zip", accept: ".zip" },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
    guide: `${DOCS_URL}/guide/imports/trakt/`,
  },
  letterboxd: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.letterboxd,
    get description() {
      return m.import_source_letterboxd_description();
    },
    href: "/app/settings/import/letterboxd",
    input: { type: "zip", accept: ".zip" },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
    guide: `${DOCS_URL}/guide/imports/letterboxd/`,
  },
  imdb: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.imdb,
    get description() {
      return m.import_source_imdb_description();
    },
    href: "/app/settings/import/imdb",
    // IMDb exports ratings, watchlist and each list as separate CSVs, taken
    // in one run. They have shipped as UTF-8 and as Windows-1252 depending on
    // the year, so the decoder sniffs rather than trusting one of them.
    input: {
      type: "csv",
      accept: ".csv,text/csv",
      textEncoding: "auto",
      multiple: true,
    },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
    guide: `${DOCS_URL}/guide/imports/imdb/`,
  },
  myanimelist: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.myanimelist,
    get description() {
      return m.import_source_myanimelist_description();
    },
    href: "/app/settings/import/myanimelist",
    input: { type: "xml", accept: ".xml,application/xml,text/xml" },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
    guide: `${DOCS_URL}/guide/imports/myanimelist/`,
  },
  anilist: {
    // Back once it reads AniList's data export: its API may not feed a
    // tracker like this one.
    comingSoon: true,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.anilist,
    get description() {
      return m.import_source_anime_description();
    },
  },
  simkl: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.simkl,
    get description() {
      return m.import_source_simkl_description();
    },
    href: "/app/settings/import/simkl",
    input: { type: "oauth" },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
  },
  tmdb: {
    comingSoon: false,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.tmdb,
    get description() {
      return m.import_source_tmdb_description();
    },
    href: "/app/settings/import/tmdb",
    // One CSV each for the ratings, the watchlist and the favorites.
    input: { type: "csv", accept: ".csv,text/csv", multiple: true },
    noun: {
      get one() {
        return m.library_title_one();
      },
      get many() {
        return m.library_title_many();
      },
    },
    guide: `${DOCS_URL}/guide/imports/tmdb/`,
  },
  kitsu: {
    comingSoon: true,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.kitsu,
    get description() {
      return m.import_source_anime_description();
    },
  },
  steam: {
    comingSoon: false,
    domain: Domain.GAMES,
    label: IMPORT_SOURCE_NAMES.steam,
    get description() {
      return m.import_source_steam_description();
    },
    href: "/app/settings/import/steam",
    input: {
      type: "steamId",
      get placeholder() {
        return m.import_source_steam_placeholder();
      },
    },
    noun: {
      get one() {
        return m.common_game();
      },
      get many() {
        return m.common_games();
      },
    },
    // It resyncs its own counters.
    addsOnly: true,
    get commitLabel() {
      return m.import_steam_sync_action();
    },
    get doneNote() {
      return m.import_steam_no_sessions();
    },
    guide: `${DOCS_URL}/guide/imports/steam/`,
  },
  storygraph: {
    comingSoon: false,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.storygraph,
    get description() {
      return m.import_source_books_csv_description();
    },
    href: "/app/settings/import/storygraph",
    input: { type: "csv", accept: ".csv,text/csv" },
    noun: {
      get one() {
        return m.common_book();
      },
      get many() {
        return m.common_books();
      },
    },
    guide: `${DOCS_URL}/guide/imports/storygraph/`,
  },
  goodreads: {
    comingSoon: false,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.goodreads,
    get description() {
      return m.import_source_books_csv_description();
    },
    href: "/app/settings/import/goodreads",
    input: { type: "csv", accept: ".csv,text/csv" },
    noun: {
      get one() {
        return m.common_book();
      },
      get many() {
        return m.common_books();
      },
    },
    guide: `${DOCS_URL}/guide/imports/goodreads/`,
  },
  babelio: {
    comingSoon: false,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.babelio,
    get description() {
      return m.import_source_books_csv_description();
    },
    href: "/app/settings/import/babelio",
    input: {
      type: "csv",
      accept: ".csv,text/csv",
      textEncoding: "windows-1252",
    },
    noun: {
      get one() {
        return m.common_book();
      },
      get many() {
        return m.common_books();
      },
    },
    guide: `${DOCS_URL}/guide/imports/babelio/`,
  },
  librarything: {
    comingSoon: true,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.librarything,
    get description() {
      return m.import_source_books_description();
    },
  },
  csv: {
    comingSoon: false,
    // Its rows span every domain: the import page lists it on its own, above
    // the domains, and this one only picks the wizard's defaults.
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.csv,
    get description() {
      return m.import_source_csv_description();
    },
    href: "/app/settings/import/csv",
    input: { type: "csv", accept: ".csv,.tsv,text/csv" },
    noun: {
      get one() {
        return m.common_work();
      },
      get many() {
        return m.common_works();
      },
    },
    // It spans every domain, too wide to wipe.
    addsOnly: true,
    guide: `${DOCS_URL}/guide/imports/csv/`,
    newBadgeKey: "csv-import",
  },
  bookwyrm: {
    comingSoon: true,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.bookwyrm,
    get description() {
      return m.import_source_books_description();
    },
  },
  opml: {
    comingSoon: false,
    domain: Domain.PODCASTS,
    label: IMPORT_SOURCE_NAMES.opml,
    get description() {
      return m.import_source_opml_description();
    },
    href: "/app/settings/import/opml",
    // Android hands an .opml over with no type of its own, and would grey it
    // out were a type asked for.
    input: { type: "xml", accept: ".opml,.xml" },
    noun: {
      get one() {
        return m.common_podcast();
      },
      get many() {
        return m.import_noun_podcasts();
      },
    },
    // Subscriptions alone: they add shows, and never replace the listens.
    addsOnly: true,
    guide: `${DOCS_URL}/guide/imports/opml/`,
  },
  spotify: {
    comingSoon: true,
    domain: Domain.PODCASTS,
    label: IMPORT_SOURCE_NAMES.spotify,
    get description() {
      return m.import_source_spotify_description();
    },
  },
  serializd: {
    comingSoon: true,
    domain: Domain.MEDIA,
    label: IMPORT_SOURCE_NAMES.serializd,
    get description() {
      return m.import_source_serializd_description();
    },
  },
  lastfm: {
    comingSoon: true,
    domain: Domain.MUSIC,
    label: IMPORT_SOURCE_NAMES.lastfm,
    get description() {
      return m.import_source_lastfm_description();
    },
  },
  rateyourmusic: {
    comingSoon: true,
    domain: Domain.MUSIC,
    label: IMPORT_SOURCE_NAMES.rateyourmusic,
    get description() {
      return m.import_source_rym_description();
    },
  },
  discogs: {
    comingSoon: true,
    domain: Domain.MUSIC,
    label: IMPORT_SOURCE_NAMES.discogs,
    get description() {
      return m.import_source_discogs_description();
    },
  },
  listenbrainz: {
    comingSoon: false,
    domain: Domain.MUSIC,
    label: IMPORT_SOURCE_NAMES.listenbrainz,
    get description() {
      return m.import_source_listenbrainz_description();
    },
    href: "/app/settings/import/listenbrainz",
    input: {
      type: "username",
      get placeholder() {
        return m.import_source_listenbrainz_placeholder();
      },
      orZip: {
        get label() {
          return m.import_source_listenbrainz_zip();
        },
      },
    },
    noun: {
      get one() {
        return m.common_album();
      },
      get many() {
        return m.common_albums_lower();
      },
    },
    // A listening history only adds listens.
    addsOnly: true,
    guide: `${DOCS_URL}/guide/imports/listenbrainz/`,
  },
  hardcover: {
    comingSoon: true,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.hardcover,
    get description() {
      return m.import_source_books_csv_description();
    },
  },
  calibre: {
    comingSoon: true,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.calibre,
    get description() {
      return m.import_source_calibre_description();
    },
  },
  libib: {
    comingSoon: true,
    domain: Domain.BOOKS,
    label: IMPORT_SOURCE_NAMES.libib,
    get description() {
      return m.import_source_books_csv_description();
    },
  },
  boardgamegeek: {
    comingSoon: true,
    domain: Domain.BOARDGAMES,
    label: IMPORT_SOURCE_NAMES.boardgamegeek,
    get description() {
      return m.import_source_boardgamegeek_description();
    },
  },
} satisfies Record<ImportSource, ImportSourceDescriptor>;

export type AvailableImportSource = {
  [
    K in ImportSource
  ]: (typeof IMPORTS_DEFINITION)[K]["comingSoon"] extends false ? K : never;
}[ImportSource];
