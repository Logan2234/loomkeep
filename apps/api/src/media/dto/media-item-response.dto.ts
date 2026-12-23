import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";

/** A persisted media referenced by at least one user (on-demand cache). */
export class MediaItemResponseDto {
  /** Not out yet (unreleased film, unaired anime); absent on older responses. */
  upcoming?: boolean;
  id!: string;
  type!: MediaType;
  title!: string;
  coverUrl!: string | null;
  canonicalSource!: CatalogSource;

  /**
   * External ID in `canonicalSource`. With `type` it forms the catalogue
   * identity used to address the media page (`/media/{type}/{sourceId}`).
   */
  sourceId!: string;

  /** A film's length in minutes; null for a series, or when unknown. */
  runtimeMin!: number | null;

  /** Year it first came out; null when the catalogue has no date. */
  releaseYear!: number | null;
}
