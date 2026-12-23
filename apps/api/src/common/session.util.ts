import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "./app.exception";

/** Sessions a page of a work's history holds. */
export const SESSION_PAGE_SIZE = 10;

export function sessionDate(value: string): Date {
  const date = new Date(value);

  if (date.getTime() > Date.now()) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibrarySessionDateFuture,
    );
  }

  return date;
}

export function normalizeSessionNotes(
  notes: string | null | undefined,
): string | null {
  const trimmed = notes?.trim();
  return trimmed ? trimmed : null;
}
