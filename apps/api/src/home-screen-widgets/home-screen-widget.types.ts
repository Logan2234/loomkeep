import type { SessionDomain } from "@loomkeep/shared/contracts";
import type { NextEpisodeResponseDto } from "../media/dto/next-episode-response.dto";

/**
 * Lets the Android app's home-screen widgets (MOB-20) read and act without
 * the WebView's session: tied to that session, it stops working once the
 * session ends.
 */
export interface HomeScreenWidgetTokenDto {
  token: string;
}

/** A show in progress, for the « À suivre » widget. */
export interface HomeScreenWidgetShowDto {
  entryId: string;
  title: string;
  coverUrl: string | null;
  /** The app page the widget opens, e.g. `/app/media/tv/95396`. */
  path: string;
  next: NextEpisodeResponseDto;
  watchedEpisodes: number;
  totalEpisodes: number;
}

/** An upcoming release, for the « Sorties » widget. */
export interface HomeScreenWidgetReleaseDto {
  kind: "EPISODE" | "MOVIE" | "GAME" | "ALBUM";
  title: string;
  coverUrl: string | null;
  path: string;
  seasonNumber: number | null;
  episodeNumber: number | null;
  /** ISO date; the widget tells today's releases from later ones itself, in the device's time zone. */
  airDate: string;
  /** A game or an album dated to a month sits on its 1st. */
  releasePrecision?: "DAY" | "MONTH";
}

/** The session timer, for the « Chrono » widget. */
export interface HomeScreenWidgetTimerDto {
  domain: SessionDomain;
  entryId: string;
  title: string;
  coverUrl: string | null;
  path: string;
  /** Counted when the feed was built. */
  elapsedSeconds: number;
  paused: boolean;
}

/** A game or book's latest session, which the « Chrono » widget can start again. */
export interface HomeScreenWidgetSessionDto {
  domain: SessionDomain;
  entryId: string;
  title: string;
  coverUrl: string | null;
  path: string;
  durationMinutes: number;
  /** ISO. */
  occurredAt: string;
}

/** « Série et niveau »: null when gamification is off on the instance. */
export interface HomeScreenWidgetProgressionDto {
  xp: number;
  level: number;
  xpInLevel: number;
  xpToNext: number;
  /** Consecutive days with a watch, a game session or a reading session. */
  streakDays: number;
  streakSecuredToday: boolean;
  /** "YYYY-MM-DD" in the account's time zone. */
  today: string;
  /** The days among the last seven, today included, with activity: "YYYY-MM-DD". */
  activeDays: string[];
}

export type HomeScreenWidgetInProgressDomain = "GAMES" | "BOOKS" | "PODCASTS";

/** A game being played, a book being read or a show with episodes waiting, for « En cours ». */
export interface HomeScreenWidgetInProgressDto {
  domain: HomeScreenWidgetInProgressDomain;
  title: string;
  coverUrl: string | null;
  path: string;
  /** Minutes played, current page, or episodes waiting. */
  count: number;
  /** A book's length in pages, when known. */
  pageCount: number | null;
  /** A podcast's latest episode waiting. */
  latestEpisodeTitle: string | null;
}

/** Something just added to the library, for « Recherche ». */
export interface HomeScreenWidgetAddedDto {
  kind: "SERIES" | "MOVIE" | "ANIME" | "GAME" | "BOOK" | "ALBUM";
  title: string;
  coverUrl: string | null;
  path: string;
  /** ISO. */
  addedAt: string;
}

/** What a widget asks the feed for (`?include=`): each only reads its own. */
export const HOME_SCREEN_WIDGET_PARTS = [
  "toWatch",
  "releases",
  "timer",
  "progression",
  "added",
  "inProgress",
  // Not a widget's own part: « Sorties » asks for it beside "releases" once
  // it can draw an album. An older APK would show one as an episode.
  "albumReleases",
] as const;
export type HomeScreenWidgetPart = (typeof HOME_SCREEN_WIDGET_PARTS)[number];

/** Every part is present; one that wasn't asked for is empty (or null). */
export interface HomeScreenWidgetFeedDto {
  /** The account's domains: a widget says so when the one it shows is off. */
  enabledDomains: string[];
  /** Most recently watched first. */
  toWatch: HomeScreenWidgetShowDto[];
  /** Soonest first, from today on. */
  releases: HomeScreenWidgetReleaseDto[];
  timer: HomeScreenWidgetTimerDto | null;
  /** Most recent first, one per game or book, the timer's own left out. */
  sessions: HomeScreenWidgetSessionDto[];
  /** Played and read over the last seven days. */
  weekMinutes: number;
  progression: HomeScreenWidgetProgressionDto | null;
  /** Most recent first, across every domain. */
  added: HomeScreenWidgetAddedDto[];
  /** Every domain's own, the last touched first: the widget shows the one it was set to. */
  inProgress: HomeScreenWidgetInProgressDto[];
}

/** Starts the session timer from « Chrono ». */
export interface HomeScreenWidgetStartTimerDto {
  domain: SessionDomain;
  entryId: string;
}

/** Marks a show's next episode watched from the widget's button. */
export interface HomeScreenWidgetWatchNextDto {
  entryId: string;
  /** The episode the widget showed: nothing happens once it's no longer the next one. */
  episodeId: string;
}
