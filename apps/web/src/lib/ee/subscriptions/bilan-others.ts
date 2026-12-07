// How many missing services the bilan names: the few worth weighing.
const SHOWN = 3;

/**
 * The services the user lacks worth naming, most pile titles first. A service
 * absent from the region's catalog has no name to show, and a variant of one
 * already named ("Amazon Prime Video Free with Ads", "… Amazon Channel")
 * would only repeat it.
 */
export function visibleOthers<T extends { providerId: number }>(
  others: T[],
  nameOf: (providerId: number) => string | undefined,
): (T & { name: string })[] {
  const shown: (T & { name: string })[] = [];

  for (const other of others) {
    const name = nameOf(other.providerId);
    if (!name) continue;

    if (shown.some((s) => name.startsWith(s.name) || s.name.startsWith(name))) {
      continue;
    }

    shown.push({ ...other, name });
    if (shown.length === SHOWN) break;
  }

  return shown;
}
