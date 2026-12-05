import * as env from "$app/env/public";
import { page } from "$app/state";
import { isHostedHostname } from "@loomkeep/shared/rules";

/**
 * Whether this is loomkeep.app rather than a self-hosted instance. Read from
 * the address, so a server-rendered page knows it before `/api/config`.
 * `PUBLIC_FORCE_HOSTED` shows that variant from localhost (dev, CI audits).
 */
export function isHostedUrl(url: Pick<URL, "hostname">): boolean {
  return env.PUBLIC_FORCE_HOSTED === "true" || isHostedHostname(url.hostname);
}

export function isHostedInstance(): boolean {
  return isHostedUrl(page.url);
}
