interface ReadingSession {
  pagesRead: number;
  startPage: number | null;
  endPage: number | null;
}

export function bookSessionAggregate(
  baselinePage: number,
  referencePageCount: number | null,
  sessions: ReadingSession[],
): {
  currentPage: number;
  completionSuggested: boolean;
} {
  let currentPage = baselinePage;

  for (const session of sessions) {
    if (session.startPage === null || session.endPage === null) {
      currentPage += session.pagesRead;
    } else {
      currentPage = Math.max(currentPage, session.endPage);
    }
  }

  currentPage =
    referencePageCount === null
      ? currentPage
      : Math.min(currentPage, referencePageCount);

  return {
    currentPage,
    completionSuggested:
      referencePageCount !== null && currentPage >= referencePageCount,
  };
}
