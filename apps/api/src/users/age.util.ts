/** Strips 18+ items from a list unless the caller is allowed to see them. */
export function filterAdultContent<T extends { isAdult: boolean }>(
  items: T[],
  allowed: boolean,
): T[] {
  return allowed ? items : items.filter((item) => !item.isAdult);
}
