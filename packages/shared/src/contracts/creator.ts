/**
 * Catalogue a creator page reads from, as it appears in the page's URL
 * (`/app/people/tmdb/137427`). One closed list spanning every domain: a
 * person can be a TMDB credit, an IGDB company, an Open Library author or a
 * MusicBrainz artist.
 */
export const CreatorSource = {
  TMDB: "tmdb",
  IGDB: "igdb",
  OPEN_LIBRARY: "openlibrary",
  MUSICBRAINZ: "musicbrainz",
} as const;

export type CreatorSource = (typeof CreatorSource)[keyof typeof CreatorSource];

/** One role group on a creator page ("Directing", "Acting"…). */
export const CreatorGroupKey = {
  DIRECTING: "DIRECTING",
  WRITING: "WRITING",
  PRODUCTION: "PRODUCTION",
  SOUND: "SOUND",
  CAMERA: "CAMERA",
  EDITING: "EDITING",
  ART: "ART",
  CREW: "CREW",
  ACTING: "ACTING",
  // An artist's discography, by kind of release.
  ALBUMS: "ALBUMS",
  EPS: "EPS",
  LIVE: "LIVE",
  COMPILATIONS: "COMPILATIONS",
  SINGLES: "SINGLES",
} as const;

export type CreatorGroupKey =
  (typeof CreatorGroupKey)[keyof typeof CreatorGroupKey];

/**
 * What a credit amounts to. A page lists `WORK` and `SHORT` credits as the
 * person's works; the others are appearances and mentions, listed apart so
 * they don't bury them.
 */
export const CreatorCreditKind = {
  WORK: "WORK",
  /** A film of 40 minutes or less. */
  SHORT: "SHORT",
  /** On a series as oneself: talk show, ceremony, reality show. */
  TV_APPEARANCE: "TV_APPEARANCE",
  /** In a documentary film as oneself (making-of, portrait). */
  DOCUMENTARY: "DOCUMENTARY",
  /** In a fiction film as oneself. */
  CAMEO: "CAMEO",
  /** Thanked in the credits, with no other job in the group. */
  THANKS: "THANKS",
  /** A book gathering several authors, edited by someone else. */
  ANTHOLOGY: "ANTHOLOGY",
  /** Several of the author's books in one volume or box set. */
  OMNIBUS: "OMNIBUS",
} as const;

export type CreatorCreditKind =
  (typeof CreatorCreditKind)[keyof typeof CreatorCreditKind];

/** What a search hit for a creator opens: a person's, a studio's or a franchise's page. */
export const CreatorSearchKind = {
  PERSON: "PERSON",
  STUDIO: "STUDIO",
  FRANCHISE: "FRANCHISE",
} as const;

export type CreatorSearchKind =
  (typeof CreatorSearchKind)[keyof typeof CreatorSearchKind];

/** A production company, or a network that airs series. TMDB keeps them apart: their ids overlap. */
export const StudioKind = {
  COMPANY: "COMPANY",
  NETWORK: "NETWORK",
} as const;

export type StudioKind = (typeof StudioKind)[keyof typeof StudioKind];

/** How a studio's catalogue is sorted: "known" puts the most voted first. */
export const StudioWorkOrder = {
  KNOWN: "known",
  NEWEST: "newest",
  OLDEST: "oldest",
} as const;

export type StudioWorkOrder =
  (typeof StudioWorkOrder)[keyof typeof StudioWorkOrder];

/** An IGDB company's games: those it developed, or those it published. */
export const GameCompanyRole = {
  DEVELOPED: "DEVELOPED",
  PUBLISHED: "PUBLISHED",
} as const;

export type GameCompanyRole =
  (typeof GameCompanyRole)[keyof typeof GameCompanyRole];
