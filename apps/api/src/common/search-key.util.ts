/** What a cached search is filed under: case and spacing don't make another one. */
export const searchKey = (query: string): string =>
  query.trim().toLowerCase().replace(/\s+/g, " ");
