import {
  API_KEY_RESOURCES,
  type ApiKeyScope,
  readScope,
} from "@loomkeep/shared/contracts";

export const API_KEY_SCOPES: readonly ApiKeyScope[] =
  API_KEY_RESOURCES.map(readScope);

/** Every secret starts with it, so a leaked key is recognisable at a glance. */
export const API_KEY_PREFIX = "lk_";

/**
 * A safety net against a runaway script, not a product limit: the request
 * quota is what actually bounds usage. Never shown until reached.
 */
export const MAX_API_KEYS_PER_USER = 100;
