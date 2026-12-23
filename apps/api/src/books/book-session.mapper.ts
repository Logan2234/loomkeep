import { type BookSession } from "@prisma/client";
import type { BookSessionResponseDto } from "./dto/book-session-response.dto";

export function toBookSessionDto(
  session: BookSession,
  readingNumber: number | null = null,
): BookSessionResponseDto {
  return {
    id: session.id,
    readingId: session.readingId,
    readingNumber,
    durationMinutes: session.durationMinutes,
    pagesRead: session.pagesRead,
    startPage: session.startPage,
    endPage: session.endPage,
    notes: session.notes,
    occurredAt: session.occurredAt.toISOString(),
    source: session.source,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  };
}
