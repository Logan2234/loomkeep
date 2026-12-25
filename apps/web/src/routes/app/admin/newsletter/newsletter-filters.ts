import { foldAdminSearch } from "#lib/admin/admin-search.js";

export function filterNewsletterSends<T extends { title: string }>(
  sends: T[],
  search: string,
): T[] {
  const query = foldAdminSearch(search).trim();
  return sends.filter((send) => foldAdminSearch(send.title).includes(query));
}
