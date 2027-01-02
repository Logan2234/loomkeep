import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "./app.exception";
import { sleep } from "./async.util";

// A hung provider must not hold a request open indefinitely.
export const HTTP_TIMEOUT_MS = 10_000;

export function identifyingUserAgent(contact: string | undefined): string {
  return `Loomkeep/1.0 (${contact ?? "self-hosted, no contact provided"})`;
}

// Transient failures (429/5xx) get a couple of retries with backoff — a
// provider hiccup shouldn't surface as a user-facing error.
const MAX_ATTEMPTS = 3;

/**
 * Fetch JSON from an upstream catalogue provider, mapping the HTTP-response
 * outcomes every provider handles the same way: a 404 → NotFound (only when a
 * `notFoundMessage` is given — some providers never return 404), any other
 * non-2xx → BadGateway. Requests time out after 10s, and 429/5xx responses
 * are retried with backoff before giving up.
 *
 * The parsed body is returned as `T`. Providers wrapping their payload in an
 * envelope (GraphQL's `{ data, errors }`) pass that envelope as `T` and handle
 * their own in-band errors on top.
 *
 * `maxRetryDelayMs` bounds how long a retry is allowed to wait: if the
 * computed delay (from `Retry-After` or backoff) would exceed it, the call
 * gives up immediately instead of holding the request open. Some providers
 * respond to a 429 with a `Retry-After` in the tens of seconds (an outright
 * temporary ban, not a "slow down") — waiting that out inline would just
 * trade a clean error for a client-side timeout.
 *
 * `timeoutMs` replaces the 10s of each attempt, for a query known to be slow.
 *
 * `onAttempt`, when given, fires once per actual HTTP attempt (including
 * retries) — the hook a caller uses to count real requests against a
 * provider quota (see QuotaTrackerService), as opposed to counting once per
 * `fetchJson()` call, which would undercount a call retried on 429/5xx.
 * `beforeAttempt` waits for a provider's throttle before counting a request;
 * `isRetryable` overrides the default HTTP retry policy for that provider.
 * `onResponse` gets each attempt's HTTP status, or null when none came back
 * (network error, timeout): what the provider metrics count.
 */
export async function fetchJson<T>(
  url: string | URL,
  init: RequestInit,
  opts: {
    sourceLabel: string;
    notFoundMessage?: string;
    maxRetryDelayMs?: number;
    timeoutMs?: number;
    onAttempt?: () => void;
    beforeAttempt?: () => Promise<void>;
    isRetryable?: (status: number) => boolean;
    onResponse?: (status: number | null) => void;
  },
): Promise<T> {
  let lastStatus = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (opts.beforeAttempt) await opts.beforeAttempt();
    opts.onAttempt?.();
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      opts.timeoutMs ?? HTTP_TIMEOUT_MS,
    );

    let response: Response;

    try {
      response = await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      clearTimeout(timeout);
      opts.onResponse?.(null);

      if (attempt < MAX_ATTEMPTS) {
        await sleep(retryDelayMs(null, attempt));
        continue;
      }

      throw new AppException(
        HttpStatus.BAD_GATEWAY,
        ErrorCode.CatalogProviderUnavailable,
        undefined,
        `${opts.sourceLabel} request failed: ${(err as Error).message}`,
      );
    }

    opts.onResponse?.(response.status);

    if (response.ok) {
      // The timeout stays armed through the body: a provider that sends its
      // headers and then stalls would otherwise hold the caller forever.
      try {
        return (await response.json()) as T;
      } catch (err) {
        throw new AppException(
          HttpStatus.BAD_GATEWAY,
          ErrorCode.CatalogProviderUnavailable,
          undefined,
          `${opts.sourceLabel} response unreadable: ${(err as Error).message}`,
        );
      } finally {
        clearTimeout(timeout);
      }
    }

    clearTimeout(timeout);

    if (opts.notFoundMessage && response.status === 404) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogItemNotFound,
        undefined,
        opts.notFoundMessage,
      );
    }

    lastStatus = response.status;
    const transient = opts.isRetryable
      ? opts.isRetryable(response.status)
      : response.status === 429 || response.status >= 500;

    if (transient && attempt < MAX_ATTEMPTS) {
      const delay = retryDelayMs(response.headers.get("Retry-After"), attempt);

      if (opts.maxRetryDelayMs !== undefined && delay > opts.maxRetryDelayMs) {
        break;
      }

      await sleep(delay);
      continue;
    }

    break;
  }

  throw new AppException(
    HttpStatus.BAD_GATEWAY,
    ErrorCode.CatalogProviderUnavailable,
    undefined,
    `${opts.sourceLabel} request failed with status ${lastStatus}`,
  );
}

/** `Retry-After` (seconds) when one is sent; else exponential backoff. */
function retryDelayMs(
  retryAfterHeader: string | null,
  attempt: number,
): number {
  const retryAfterSec = Number(retryAfterHeader);

  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return retryAfterSec * 1000;
  }

  return 500 * 2 ** (attempt - 1); // 500ms, then 1000ms.
}
