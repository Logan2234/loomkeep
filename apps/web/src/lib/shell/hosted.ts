import { page } from "$app/state";
import { isHostedHostname } from "@loomkeep/shared/rules";

/**
 * Whether this is loomkeep.app rather than a self-hosted instance. Read from
 * the address, so a server-rendered page knows it before `/api/config`.
 */
export function isHostedInstance(): boolean {
  return isHostedHostname(page.url.hostname);
}
