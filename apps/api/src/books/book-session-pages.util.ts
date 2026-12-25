import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { type BookSession } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { UpdateBookSessionDto } from "./dto/update-book-session.dto";

function invalidPages(): never {
  throw new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.LibrarySessionInvalidPages,
  );
}

export function normalizePages(
  dto: {
    pagesRead?: number;
    startPage?: number | null;
    endPage?: number | null;
  },
  referencePageCount: number | null,
): {
  pagesRead: number;
  startPage: number | null;
  endPage: number | null;
} {
  if (!referencePageCount) invalidPages();
  const quantity = dto.pagesRead !== undefined;
  const range =
    (dto.startPage !== null && dto.startPage !== undefined) ||
    (dto.endPage !== null && dto.endPage !== undefined);
  if (quantity === range) invalidPages();

  if (quantity) {
    if (dto.pagesRead! > referencePageCount) invalidPages();
    return { pagesRead: dto.pagesRead!, startPage: null, endPage: null };
  }

  if (
    dto.startPage === null ||
    dto.startPage === undefined ||
    dto.endPage === null ||
    dto.endPage === undefined ||
    dto.endPage <= dto.startPage ||
    dto.endPage > referencePageCount
  ) {
    invalidPages();
  }

  return {
    pagesRead: dto.endPage - dto.startPage,
    startPage: dto.startPage,
    endPage: dto.endPage,
  };
}

export function normalizeUpdatePages(
  before: BookSession,
  dto: UpdateBookSessionDto,
  referencePageCount: number | null,
) {
  if (dto.pagesRead !== undefined) {
    return normalizePages({ pagesRead: dto.pagesRead }, referencePageCount);
  }

  if (dto.startPage !== undefined || dto.endPage !== undefined) {
    return normalizePages(
      {
        startPage: dto.startPage,
        endPage: dto.endPage,
      },
      referencePageCount,
    );
  }

  return {
    pagesRead: before.pagesRead,
    startPage: before.startPage,
    endPage: before.endPage,
  };
}

export function assertEdition(entry: {
  editionKey: string | null;
  referencePageCount: number | null;
}): void {
  if (!entry.editionKey || !entry.referencePageCount) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibraryBookEditionRequired,
    );
  }
}
