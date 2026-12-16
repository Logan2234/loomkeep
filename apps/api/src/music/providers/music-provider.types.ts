import type { MusicSource } from "@loomkeep/shared/enums";
import type { ProviderExternalId } from "../../common/provider-external-id";
import type { ListenLinkResponseDto } from "../dto/music-detail-response.dto";
import type { MusicExternalLinkResponseDto } from "../dto/music-external-link-response.dto";
import type { MusicSummaryResponseDto } from "../dto/music-summary-response.dto";
import type { MusicTrackResponseDto } from "../dto/music-track-response.dto";

/**
 * An album without its editions: what the MusicBrainz release group, or the
 * local catalog (ADR 0008), knows on its own.
 */
export interface ProviderMusicCore {
  summary: MusicSummaryResponseDto;
  /** Null when the source can't tell (the local catalog has no genres). */
  genres: string[] | null;
  albumType: string | null;
  releaseDate: string | null;
  releaseDatePrecision: "day" | "month" | "year" | null;
  /** The first credited artist, for {@link MusicCatalogProvider.getExtras}. */
  primaryArtistId: string | null;
  /** The album's Wikidata item ("Q…"), the way to its Wikipedia article. */
  wikidataId: string | null;
  externalIds: ProviderExternalId<MusicSource>[];
  tags: string[];
  disambiguation: string | null;
  externalLinks: MusicExternalLinkResponseDto[];
  /** The album's own links, by MusicBrainz relationship type. */
  urlRelations: MusicUrlRelation[];
}

export interface MusicUrlRelation {
  type: string;
  url: string;
}

/** Everything a provider knows about one album, in canonical form. */
export interface ProviderMusicDetails extends Omit<
  ProviderMusicCore,
  "urlRelations"
> {
  trackCount: number | null;
  listenLinks: ListenLinkResponseDto[];
  label: string | null;
  catalogNumber: string | null;
  tracks: MusicTrackResponseDto[];
  totalDurationMs: number | null;
  /**
   * The editions request failed: tracks, duration, label and listening links
   * are missing, so the copy must not pass for a fresh one.
   */
  partial?: boolean;
}

/** What an album page shows below the fold, fetched after the page itself. */
export interface ProviderMusicExtras {
  /** Other albums by the primary artist, standing in for "similar titles". */
  sameArtistAlbums: MusicSummaryResponseDto[];
  extraCoverImages: { url: string; type: string }[];
  /** A source failed (rather than having nothing): not to be kept. */
  partial?: boolean;
}

export interface MusicCatalogProvider {
  readonly source: MusicSource;
  search(query: string): Promise<MusicSummaryResponseDto[]>;
  getDetails(sourceId: string): Promise<ProviderMusicDetails>;
  getExtras(
    sourceId: string,
    primaryArtistId: string | null,
  ): Promise<ProviderMusicExtras>;
}
