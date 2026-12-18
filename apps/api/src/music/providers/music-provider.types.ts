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
  /** From Wikidata (MUS-15); null while unknown, so the stored ones stay. */
  genres: string[] | null;
  albumType: string | null;
  releaseDate: string | null;
  releaseDatePrecision: "day" | "month" | "year" | null;
  /** The first credited artist, for {@link MusicCatalogProvider.getExtras}. */
  primaryArtistId: string | null;
  /** Every credited artist, in order. */
  artistCredits: MusicArtistCredit[];
  /** The album's Wikidata item ("Q…"), the way to its Wikipedia article. */
  wikidataId: string | null;
  externalIds: ProviderExternalId<MusicSource>[];
  disambiguation: string | null;
  externalLinks: MusicExternalLinkResponseDto[];
  /** The album's own links, by MusicBrainz relationship type. */
  urlRelations: MusicUrlRelation[];
}

export interface MusicArtistCredit {
  /** The artist's MusicBrainz id. */
  id: string;
  name: string;
  sortName: string;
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
  /** The MusicBrainz edition `tracks` come from, for their credits (MUS-41). */
  releaseId?: string | null;
  totalDurationMs: number | null;
  /**
   * The editions request failed: tracks, duration, label and listening links
   * are missing, so the copy must not pass for a fresh one.
   */
  partial?: boolean;
}

/** An artist and their release groups, for their page (MUS-31). */
export interface ProviderMusicArtist {
  id: string;
  name: string;
  /** "Group", "Person", "Orchestra"…, as MusicBrainz types artists. */
  type: string | null;
  /** "YYYY", "YYYY-MM" or "YYYY-MM-DD": birth or formation. */
  begin: string | null;
  /** Death or split. */
  end: string | null;
  wikidataId: string | null;
  releaseGroups: ArtistReleaseGroup[];
}

/** An artist whose name matched a creator search (MUS-33). */
export interface MusicArtistMatch {
  id: string;
  name: string;
  /** How many release groups credit them; null from the live API, which doesn't count them. */
  releaseGroupCount: number | null;
  /** The live API's relevance (0 to 100); null from the local catalog. */
  score: number | null;
  /** Their best known release group, to tell namesakes apart. */
  topReleaseGroup: string | null;
}

export interface ArtistReleaseGroup {
  summary: MusicSummaryResponseDto;
  /** "Live", "Compilation", "Soundtrack"… */
  secondaryTypes: string[];
  /** "YYYY", "YYYY-MM" or "YYYY-MM-DD". */
  firstReleaseDate: string | null;
  /** How many editions: how known it is. Null when the source doesn't count them. */
  releaseCount: number | null;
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
