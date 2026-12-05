import { isHostedUrl } from "#lib/shell/hosted.js";
import { error } from "@sveltejs/kit";
import type { LayoutLoad } from "./$types";

// Render per request so browser language and explicit locale cookies also
// apply to the initial HTML of these indexable documents.
export const prerender = false;

// These texts speak for loomkeep.app. On a self-host, the terms and privacy
// addresses survive only to lead to the operator's own (see +layout.svelte).
export const load: LayoutLoad = ({ url }) => {
  if (
    !isHostedUrl(url) &&
    !/\/(terms-of-service|privacy-policy)\/?$/.test(url.pathname)
  ) {
    error(404);
  }
};
