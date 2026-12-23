/**
 * Static files fetched only on demand: the third-party notices (a megabyte
 * of license texts, see scripts/third-party-notices.mjs) would otherwise be
 * downloaded by every install of the app.
 */
const NOT_PRECACHED = new Set(["/THIRD_PARTY_NOTICES.txt"]);

export function precachedAssets<T extends { path: string }>(assets: T[]): T[] {
  return assets.filter(({ path }) => !NOT_PRECACHED.has(path));
}
