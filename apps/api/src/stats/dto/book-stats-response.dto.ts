export class BookExtremeResponseDto {
  title!: string;
  pages!: number;
  href!: string;
}

export class AuthorPagesResponseDto {
  author!: string;
  pages!: number;
}

export class BookStatsResponseDto {
  /** Pages counted from READ books (full) plus READING books (current position). */
  pagesRead!: number;

  /** Across READ books with a known page count; null when none do. */
  avgPagesPerRead!: number | null;

  /** Only among READ books with a known page count; null when none do. */
  longestBook!: BookExtremeResponseDto | null;
  shortestBook!: BookExtremeResponseDto | null;

  /** Full ranked list, pages descending — the front caps the display. */
  topAuthorsByPages!: AuthorPagesResponseDto[];

  /** Across the whole library, any status. */
  distinctAuthorsCount!: number;

  /** Completed rereads beyond each book's first completion. */
  rereadsCount!: number;

  /** READING entries whose latest session is older than 30 days. */
  pausedInProgressCount!: number;
}
