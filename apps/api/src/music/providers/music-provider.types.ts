import type { MusicSource } from "@loomkeep/shared/enums";
import type { ProviderExternalId } from "../../common/provider-external-id";
import type { ListenLinkResponseDto } from "../dto/music-detail-response.dto";
import type { MusicExternalLinkResponseDto } from "../dto/music-external-link-response.dto";
import type { MusicSummaryResponseDto } from "../dto/music-summary-response.dto";
import type { MusicTrackResponseDto } from "../dto/music-track-response.dto";

/** Everything a provider knows about one album, in canonical form. */
export interface ProviderMusicDetails {
  summary: MusicSummaryResponseDto;
  genres: string[];
  albumType: string | null;
  trackCount: number | null;
  releaseDate: string | null;
  releaseDatePrecision: "day" | "month" | "year" | null;
  /** Other albums by the primary artist, standing in for "similar titles". */
  sameArtistAlbums: MusicSummaryResponseDto[];
  externalIds: ProviderExternalId<MusicSource>[];
  tags: string[];
  disambiguation: string | null;
  externalLinks: MusicExternalLinkResponseDto[];
  listenLinks: ListenLinkResponseDto[];
  label: string | null;
  catalogNumber: string | null;
  tracks: MusicTrackResponseDto[];
  totalDurationMs: number | null;
  extraCoverImages: { url: string; type: string }[];
  /**
   * The editions request failed: tracks, duration, label and listening links
   * are missing, so the copy must not pass for a fresh one.
   */
  partial?: boolean;
}

export interface MusicCatalogProvider {
  readonly source: MusicSource;
  search(query: string): Promise<MusicSummaryResponseDto[]>;
  getDetails(sourceId: string): Promise<ProviderMusicDetails>;
}
