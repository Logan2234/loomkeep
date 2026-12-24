import { ErrorCode } from "@loomkeep/shared/catalog";
import { AppException } from "../common/app.exception";

const UNRELEASED_CODES: readonly string[] = [
  ErrorCode.LibraryMovieNotReleased,
  ErrorCode.LibraryAnimeNotAired,
  ErrorCode.LibraryGameNotReleased,
  ErrorCode.LibraryAlbumNotReleased,
];

/** A rating or completion refused because the work is not out yet. */
export function isUnreleasedError(error: unknown): boolean {
  return error instanceof AppException && UNRELEASED_CODES.includes(error.code);
}
