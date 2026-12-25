import type { ServiceStatusItemDto } from "#lib/api/generated/contracts.js";

/** Only loomkeep.app has a use for these. */
const HOSTED_ONLY = new Set(["quackback"]);

/** Documented extras a self-host can add: out of the way until it does. */
const OPTIONAL_EXTRAS = new Set([
  "unleash",
  "license",
  "turnstile",
  "healthchecks",
  "glitchtipApi",
  "glitchtipWeb",
]);

/**
 * The services this instance's admin gets: `listed` in the page and its
 * counts, `folded` aside. loomkeep.app lists everything.
 */
export function splitAdminServices(
  services: ServiceStatusItemDto[],
  hosted: boolean,
) {
  if (hosted) return { listed: services, folded: [] };

  const useful = services.filter(
    (service) => !service.comingSoon && !HOSTED_ONLY.has(service.key),
  );
  const isFolded = (service: ServiceStatusItemDto) =>
    !service.configured && OPTIONAL_EXTRAS.has(service.key);

  return {
    listed: useful.filter((service) => !isFolded(service)),
    folded: useful.filter(isFolded),
  };
}

/** Live or required, and either not set up or not answering. */
export function isServiceDegraded(service: ServiceStatusItemDto): boolean {
  if (service.comingSoon) return false;
  if (!service.configured) return service.required;
  return service.reachable === false;
}
