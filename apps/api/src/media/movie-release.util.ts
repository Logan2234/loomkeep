import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  isAnimeUnaired,
  movieReleaseDates,
  movieReleaseInfo,
} from "@loomkeep/shared/rules";
import { HttpStatus } from "@nestjs/common";
import type { MediaType, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import type { PrismaService } from "../prisma/prisma.service";
import { FALLBACK_REGION } from "./watch-region.util";

/** Whether a film hasn't had its first public release yet. */
export function isMovieItemUpcoming(movie: {
  movieReleaseDates: Prisma.JsonValue;
  status: string | null;
}): boolean {
  return movieReleaseInfo(
    movieReleaseDates(movie.movieReleaseDates),
    movie.status,
    FALLBACK_REGION,
  ).upcoming;
}

/** Whether a film isn't out yet, or an announced anime hasn't started airing. */
export function isMediaItemUpcoming(media: {
  type: MediaType;
  movieReleaseDates: Prisma.JsonValue;
  status: string | null;
}): boolean {
  if (media.type === "MOVIE") return isMovieItemUpcoming(media);
  return media.type === "ANIME" && isAnimeUnaired(media.status);
}

/**
 * Refuses completing, rating or reviewing a title that isn't out yet: a film
 * before its first public release, or an announced anime that hasn't started
 * airing. Following it (PLANNED) stays allowed.
 */
export async function assertMediaReleased(
  prisma: PrismaService,
  mediaItemId: string,
): Promise<void> {
  const media = await prisma.mediaItem.findUnique({
    where: { id: mediaItemId },
  });

  if (!media || !isMediaItemUpcoming(media)) return;

  throw new AppException(
    HttpStatus.BAD_REQUEST,
    media.type === "MOVIE"
      ? ErrorCode.LibraryMovieNotReleased
      : ErrorCode.LibraryAnimeNotAired,
  );
}
