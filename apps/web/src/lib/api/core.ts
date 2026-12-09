import * as env from "$app/env/public";
import type { ApiErrorBody } from "@loomkeep/shared/catalog";
import { ErrorCode } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import {
  PROFILE_PREVIEW_HEADER,
  type ProfilePreviewAudience,
} from "@loomkeep/shared/enums";
import * as Sentry from "@sentry/sveltekit";
import { auth } from "../auth/auth.svelte";
import { reauth, reauthReason } from "../auth/reauth.svelte";
import { getLocale } from "../paraglide/runtime.js";

export const API_URL = env.PUBLIC_API_URL ?? "http://localhost:3000/api";

/**
 * `message` stays for debugging (console, error reporting) — it's the API's
 * dev-facing English text and must never be shown to the user directly. Use
 * resolveApiError() (./errors.ts) to get a translated, user-facing string.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: ErrorCode | null = null,
    readonly params?: Record<string, string | number>,
    readonly details?: ApiErrorBody["details"],
    readonly requestId?: string,
    /** Seconds to wait before retrying, parsed from a 429's Retry-After header. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Set to false when a failed request must not trigger token refresh. */
  withAuth?: boolean;
  /** How long to wait for an answer; defaults to DEFAULT_TIMEOUT_MS. */
  timeoutMs?: number;
  /** A file sent as the raw body instead of JSON: the browser streams it. */
  file?: { data: Blob; contentType: string };
  /** Reads the answer as a file instead of JSON. */
  asBlob?: boolean;
  /** Reads the signed-in user's own profile as this audience sees it. */
  profilePreview?: ProfilePreviewAudience;
}

// A server that accepts the connection and never answers would otherwise
// leave the button that sent the request spinning for good.
const DEFAULT_TIMEOUT_MS = 30_000;
/** For an upload or an export, which can take minutes on a slow connection. */
export const LONG_REQUEST_TIMEOUT_MS = 5 * 60_000;

export async function request<T>(
  path: string,
  options: RequestOptions = {},
  retried = false,
  reauthenticated = false,
): Promise<T> {
  const headers: Record<string, string> = {
    "Accept-Language": getLocale(),
  };

  if (options.profilePreview) {
    headers[PROFILE_PREVIEW_HEADER] = options.profilePreview;
  }

  if (options.file) {
    headers["Content-Type"] = options.file.contentType;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body:
        options.file?.data ??
        (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      const error = new ApiError(
        0,
        "Request timed out",
        ErrorCode.NetworkTimeout,
      );
      reportToGlitchTip(error);
      throw error;
    }

    // The fetch itself failed (offline, DNS failure, VPS down) — there is no
    // HTTP response at all, so this never reaches the !response.ok branch
    // below. Most frequent failure mode on a PWA away from wifi.
    const error = new ApiError(
      0,
      "Network request failed",
      ErrorCode.NetworkOffline,
    );
    reportToGlitchTip(error);
    throw error;
  }

  // Expired access token: try one refresh, then replay the request. Not on a
  // 401 that says something else (a wrong current password, a bad code):
  // that one would only go again, and count twice against its rate limit.
  if (
    response.status === 401 &&
    options.withAuth !== false &&
    !retried &&
    (await isAccessTokenProblem(response))
  ) {
    // Throws, session kept, when the refresh itself couldn't get through
    // (offline, a deploy's 502, a 429): see refreshOnce().
    const refreshed = await tryRefresh();

    if (refreshed) {
      return request<T>(path, options, true);
    }

    auth.expire();
  }

  if (!response.ok) {
    const body = (await response
      .json()
      .catch(() => null)) as Partial<ApiErrorBody> | null;
    const retryAfterHeader = response.headers.get("Retry-After");
    const retryAfterSeconds = retryAfterHeader
      ? Number(retryAfterHeader)
      : undefined;
    const error = new ApiError(
      response.status,
      body?.message ?? `Request failed (${response.status})`,
      body?.code ?? null,
      body?.params,
      body?.details,
      body?.requestId,
      Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    );

    // A sensitive action this session hasn't confirmed lately: once the
    // person confirms it's them, the same request goes again.
    if (error.code === ErrorCode.AuthReauthRequired && !reauthenticated) {
      const reason = reauthReason(options.method ?? "GET", path);

      if (await reauth.confirm(reason)) {
        return request<T>(path, options, retried, true);
      }

      throw new ApiError(
        403,
        "Identity confirmation cancelled",
        ErrorCode.AuthReauthCancelled,
      );
    }

    reportToGlitchTip(error);
    throw error;
  }

  // Void-returning endpoints (POST/DELETE handlers with no return value) come
  // back as 200/201 with an empty body, not necessarily 204 — Nest doesn't
  // set 204 based on the handler's return type. `response.json()` throws on
  // an empty body, so check the actual text first rather than trusting the
  // status code.
  if (options.asBlob) return (await response.blob()) as T;

  const text = await response.text();
  if (!text) return undefined as T;

  try {
    return JSON.parse(text) as T;
  } catch {
    // A 2xx that isn't JSON never comes from the API: a captive portal or a
    // proxy's page answered instead, which is "not reaching the server".
    throw new ApiError(
      response.status,
      "Unreadable response",
      ErrorCode.NetworkOffline,
    );
  }
}

const ACCESS_TOKEN_CODES: ReadonlySet<string> = new Set([
  ErrorCode.AuthMissingAccessToken,
  ErrorCode.AuthInvalidAccessToken,
]);

/** A 401 about the session itself; one without a code is taken as such. */
async function isAccessTokenProblem(response: Response): Promise<boolean> {
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as Partial<ApiErrorBody> | null;
  return !body?.code || ACCESS_TOKEN_CODES.has(body.code);
}

// 5xx and network failures only: everything else (401/403/404/409/429) is an
// expected outcome and would be noise. Gated on the same DSN as
// hooks.client.ts, which is the only place Sentry.init() is called — without
// it these calls are no-ops, but the explicit check keeps the convention
// visible here too.
function reportToGlitchTip(error: ApiError): void {
  if (!env.PUBLIC_GLITCHTIP_WEB_DSN) return;

  if (error.status >= 500 || error.status === 0) {
    Sentry.captureException(error, { tags: { requestId: error.requestId } });
  }
}

// At the standard page size of 20, this covers a 20 000-item library — far
// past any real one, so hitting it means the server is misreporting `hasMore`.
const MAX_DRAINED_PAGES = 1000;

/**
 * Drains every page of a paginated `list*` call into one array — for the few
 * call sites (search panels' "already tracked" lookup) that need the whole
 * library rather than a page of it.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<PagedResult<T>>,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;

  for (;;) {
    const result = await fetchPage(page);
    items.push(...result.items);
    // Two guards against a server that never stops saying `hasMore`, which
    // would otherwise spin this loop forever: an empty page can't lead
    // anywhere, and the cap bounds the damage of any other paging bug. Both
    // return what was collected rather than throwing — callers use this for
    // an "already tracked" hint, not for a decision that must be exhaustive.
    if (!result.hasMore || result.items.length === 0) break;

    if (page >= MAX_DRAINED_PAGES) {
      console.warn(
        `fetchAllPages stopped at ${MAX_DRAINED_PAGES} pages — the server kept reporting more.`,
      );
      break;
    }

    page++;
  }

  return items;
}

// Refresh tokens rotate: the presented one is consumed server-side on success.
// Concurrent 401s (e.g. a page firing several requests at once) must therefore
// share a single refresh — otherwise the first consumes the token and the rest
// replay the now-dead one, fail, and log the user out. This mutex holds the
// in-flight refresh so late callers await it instead of starting their own.
let refreshInFlight: Promise<boolean> | null = null;

/**
 * Also called directly by the realtime socket (see socket.ts) on an
 * unexpected disconnect: EventsGateway force-disconnects a socket once its
 * connecting access token's own expiry is reached, and unlike a REST call
 * there's no 401 to react to — sharing this same mutex is what keeps that
 * case from racing an ordinary request's own refresh.
 *
 * Resolves `true` once refreshed and `false` when the session is gone;
 * rejects when the refresh couldn't get an answer about the session at all.
 */
export function tryRefresh(): Promise<boolean> {
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

// The mutex above lives in one tab, but every tab (and the installed PWA)
// shares the same cookies, so they all expire — and refresh — at once. A Web
// Lock queues them across tabs: the next one in line refreshes with the
// cookies the previous one just received. The API's superseded answer covers
// a browser without Web Locks, and a refresh racing another tab's anyway.
async function doRefresh(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("loomkeep-refresh", refreshOnce);
  }

  return refreshOnce();
}

async function refreshOnce(): Promise<boolean> {
  try {
    await request<void>(
      "/auth/refresh",
      { method: "POST", withAuth: false },
      true,
    );
    return true;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;

    // Another tab rotated the token a moment ago: its new cookies are this
    // tab's too, so the session is fine.
    if (error.code === ErrorCode.AuthRefreshSuperseded) return true;

    // Only the API saying no about the session (an expired, revoked or
    // replayed token, a suspended account) ends it. Offline, a deploy's 502
    // or a 429 says nothing about it: signing out on those logged people out
    // of a session that was still valid.
    if (error.status === 401 || error.status === 403) return false;

    throw error;
  }
}
