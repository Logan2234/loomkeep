export const API_KEY_EXPIRY_WARNING_DAYS = 7;

/**
 * What an API key can be granted access to. The public API (`/api/v1`) only
 * reads for now; a scope is `<resource>:read`, leaving room for
 * `<resource>:write` without reshaping stored keys.
 */
export const API_KEY_RESOURCES = [
  "library",
  "lists",
  "calendar",
  "stats",
  "reviews",
  "profile",
  "notifications",
  "export",
] as const;
export type ApiKeyResource = (typeof API_KEY_RESOURCES)[number];
export type ApiKeyScope = `${ApiKeyResource}:read`;

export const API_KEY_SCOPES: readonly ApiKeyScope[] =
  API_KEY_RESOURCES.map(readScope);

/** Every secret starts with it, so a leaked key is recognisable at a glance. */
export const API_KEY_PREFIX = "lk_";

export const API_KEY_NAME_MAX_LENGTH = 60;

/**
 * A safety net against a runaway script, not a product limit: the request
 * quota is what actually bounds usage. Never shown until reached.
 */
export const MAX_API_KEYS_PER_USER = 100;

export function readScope(resource: ApiKeyResource): ApiKeyScope {
  return `${resource}:read`;
}
