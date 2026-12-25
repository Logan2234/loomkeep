import { ApiError } from "#lib/api/core.js";

/**
 * Whether an emailed link was refused for good, spent or expired, rather than
 * unlucky: a failure worth trying again.
 */
export function isDeadLink(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 429
  );
}
