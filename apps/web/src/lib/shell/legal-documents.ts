import { appConfig } from "#lib/shell/config.svelte.js";
import { isHostedInstance } from "#lib/shell/hosted.js";

/**
 * Where this instance's terms and privacy policy are: loomkeep.app's own
 * pages, else what the operator points at. Empty means there is none, so
 * nothing to link nor to accept.
 */
export function legalDocumentUrls(): { terms: string; privacy: string } {
  return isHostedInstance()
    ? {
        terms: "/legal/terms-of-service",
        privacy: "/legal/privacy-policy",
      }
    : { terms: appConfig.termsUrl, privacy: appConfig.privacyUrl };
}
