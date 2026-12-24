const RELEASE_KINDS = ["episode", "movie", "game", "album", "podcast"] as const;

export type ReleaseKind = (typeof RELEASE_KINDS)[number];

/**
 * A release alert's `dedupeKey`: one row per user and release. The digest
 * reads the release back from it, and rows already stored hold this format.
 */
export const releaseKey = (kind: ReleaseKind, id: string): string =>
  `${kind}:${id}`;

/** The release a `dedupeKey` names, or null for any other alert's. */
export function parseReleaseKey(
  dedupeKey: string | null,
): { kind: ReleaseKind; id: string } | null {
  const kind = RELEASE_KINDS.find((k) => dedupeKey?.startsWith(`${k}:`));
  return dedupeKey && kind
    ? { kind, id: dedupeKey.slice(kind.length + 1) }
    : null;
}
