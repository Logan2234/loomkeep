import { getLocale } from "#lib/paraglide/runtime.js";
import { isDomainEnabled } from "#lib/work/domain-availability.js";
import { Domain } from "@loomkeep/shared/enums";

/**
 * Which import lists the member can use: Radarr and Sonarr feed films and
 * series (MEDIA), Lidarr albums (MUSIC). Call from reactive contexts, like
 * `isDomainEnabled`.
 */
export function arrDomains(): { media: boolean; music: boolean } {
  return {
    media: isDomainEnabled(Domain.MEDIA),
    music: isDomainEnabled(Domain.MUSIC),
  };
}

/** "Radarr, Sonarr and Lidarr", or "… or …", for the tools on offer. */
export function arrToolNames(
  type: "conjunction" | "disjunction" = "conjunction",
): string {
  const { media, music } = arrDomains();
  const names = [
    ...(media ? ["Radarr", "Sonarr"] : []),
    ...(music ? ["Lidarr"] : []),
  ];
  return new Intl.ListFormat(getLocale(), { type }).format(names);
}
