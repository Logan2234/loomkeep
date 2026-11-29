/** Which app area a dependency powers, for grouping in the admin services page. */
export type ServiceArea =
  | "Vidéo"
  | "Jeux"
  | "Livres"
  | "Musique"
  | "Podcasts"
  | "Jeux de société"
  | "Système";

/** Billing window a documented provider quota resets on. */
export type QuotaWindow = "day" | "month";

/** Health of one external dependency, as surfaced by the admin services page. */
/**
 * Why a service is not usable, when the reason is generic enough to have a
 * translation. Anything provider-specific travels in `detail` instead, as the
 * raw (redacted) message — untranslatable by nature, and what an operator
 * actually needs to see.
 */
export type ServiceProbeFailure =
  "missingKey" | "invalid" | "timeout" | "network" | "refused";
