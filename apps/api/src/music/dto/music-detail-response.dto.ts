import {
  LISTEN_SERVICES,
  type ListenService,
} from "@loomkeep/shared/contracts";
import { MusicSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import { MusicEntryResponseDto } from "./music-entry-response.dto";
import { MusicExternalLinkResponseDto } from "./music-external-link-response.dto";
import { MusicSummaryResponseDto } from "./music-summary-response.dto";
import { MusicTrackResponseDto } from "./music-track-response.dto";

export class ListenLinkResponseDto {
  @ApiProperty({ enum: LISTEN_SERVICES })
  service!: ListenService;

  url!: string;
}

/**
 * Everything the album detail page needs in one call: catalogue metadata
 * (cached if persisted, else fetched live) + the current user's library state.
 * `entry` is null when the album is not in the library.
 */
export class MusicDetailResponseDto {
  // See music-summary-response.dto.ts: single-member enum, needs an explicit hint.
  @ApiProperty({ enum: MusicSource })
  source!: MusicSource;

  sourceId!: string;
  title!: string;
  artists!: string[];

  /** The credited artists, each opening their page. */
  artistRefs!: CreatorRefResponseDto[];
  year!: number | null;
  coverUrl!: string | null;

  /** The album's genres, from Wikidata. */
  genres!: string[];

  /** Release-group primary type (Album/EP/Single/Compilation…), when known. */
  albumType!: string | null;

  /** Number of tracks, when known. */
  trackCount!: number | null;

  /** ISO first-release date; null when the source has none. */
  releaseDate!: string | null;

  /**
   * How precise `releaseDate` actually is — MusicBrainz dates can be
   * year-only or year-month, padded to a full date; null alongside a null
   * `releaseDate`. Display accordingly instead of implying false precision.
   */
  releaseDatePrecision!: "day" | "month" | "year" | null;

  /** Not out yet: listening to it and rating it wait for its release. */
  upcoming!: boolean;

  /** Short clarifying text MusicBrainz stores for the release-group, if any. */
  disambiguation!: string | null;

  /** Curated external links (Discogs, Bandcamp, Wikidata, official site, Wikipedia…). */
  externalLinks!: MusicExternalLinkResponseDto[];

  /** Where to listen to or buy the album, from MusicBrainz's links. */
  listenLinks!: ListenLinkResponseDto[];

  /** Record label of the representative release, when known. */
  label!: string | null;

  /** Catalog number of the representative release, when known. */
  catalogNumber!: string | null;

  /** Track listing of the representative release. */
  tracks!: MusicTrackResponseDto[];

  /** Sum of known track durations, in milliseconds; null when none are known. */
  totalDurationMs!: number | null;

  /** Cached work id when a public discussion can exist; null for a live-only item. */
  commentTargetId!: string | null;
  entry!: MusicEntryResponseDto | null;
}

/** What an album page shows below the fold, fetched after the page itself. */
export class MusicExtrasResponseDto {
  /** Other albums by the primary artist — stands in for "similar titles". */
  sameArtistAlbums!: MusicSummaryResponseDto[];

  /** Cover art beyond the main front cover (back, booklet…). */
  extraCoverImages!: { url: string; type: string }[];
}

/** An album page's first paint, from the stored row (see StoredBookDetailResponseDto). */
export class StoredMusicDetailResponseDto {
  detail!: MusicDetailResponseDto | null;
}

/** An album's catalogue details, before the listener's library state is added. */
export type MusicDetails = Omit<
  MusicDetailResponseDto,
  "commentTargetId" | "entry"
>;
