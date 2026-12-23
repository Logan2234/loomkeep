import type { CatalogSource } from "@loomkeep/shared/enums";
import {
  isAnimeUnaired,
  movieReleaseDates,
  movieReleaseInfo,
} from "@loomkeep/shared/rules";
import type { MediaExternalId, MediaItem } from "@prisma/client";
import { yearOf } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import type { MediaItemResponseDto } from "./dto/media-item-response.dto";
import { FALLBACK_REGION } from "./watch-region.util";

/** A media item as lists, cards and the calendar show it. */
export function toMediaItemDto(
  media: MediaItem & { externalIds: MediaExternalId[] },
  translatedTitle?: string,
): MediaItemResponseDto {
  return {
    id: media.id,
    type: media.type,
    title: translatedTitle ?? media.title,
    coverUrl: media.coverUrl,
    canonicalSource: media.canonicalSource as CatalogSource,
    sourceId: canonicalExternalId(media, media.externalIds),
    // A series keeps the length of an episode there.
    runtimeMin: media.type === "MOVIE" ? media.runtimeMin : null,
    releaseYear: yearOf(media.releaseDate),
    ...((media.type === "MOVIE" &&
      movieReleaseInfo(
        movieReleaseDates(media.movieReleaseDates),
        media.status,
        FALLBACK_REGION,
      ).upcoming) ||
    (media.type === "ANIME" && isAnimeUnaired(media.status))
      ? { upcoming: true }
      : {}),
  };
}
