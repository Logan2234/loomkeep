/** True for loomkeep.app and its subdomains, never for a self-hosted instance. */
export function isHostedHostname(hostname: string): boolean {
  return hostname === "loomkeep.app" || hostname.endsWith(".loomkeep.app");
}
