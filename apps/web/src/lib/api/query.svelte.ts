// Resolves query errors before they reach templates. Queries have no field
// errors because they do not submit a body.
import { toast } from "#lib/ui/toast-store.svelte.js";
import {
  createQuery,
  keepPreviousData,
  type QueryKey,
} from "@tanstack/svelte-query";
import { resolveApiError } from "./errors";

interface ApiQueryOptions<T> {
  key: QueryKey;
  fetch: () => Promise<T>;
  /** Don't fetch until this holds. Default `true`. */
  enabled?: boolean;
  /**
   * Polling interval, or a function of the latest data deciding it per
   * fetch — e.g. stop once a polled job's status leaves "running". Default
   * `false`.
   */
  refetchInterval?: number | false | ((data: T | undefined) => number | false);
  /**
   *  Opt-in — only correct when a key change means "same subject, different
   * view" (filters/sort/page/search), never "different subject". Default `false`.
   */
  keepPreviousData?: boolean;
  /** Default: the global retry (queryClient.ts). */
  retry?: number;
  /** Default: the global staleTime (queryClient.ts). */
  staleTime?: number;
  /** Extra side effect on failure; the error is resolved either way. */
  onError?: (err: unknown) => void;
  /** Surface the error as a toast in addition to `error`. Default `false`. */
  errorToast?: boolean;
  /**
   * Extra side effect when a fetch brings different data. A poll whose answer
   * is unchanged doesn't call it: TanStack keeps the same reference.
   */
  onSuccess?: (data: T) => void;
}

export function createApiQuery<T>(optionsFn: () => ApiQueryOptions<T>) {
  const query = createQuery(() => {
    const opts = optionsFn();
    return {
      queryKey: opts.key,
      queryFn: opts.fetch,
      enabled: opts.enabled ?? true,
      refetchInterval:
        typeof opts.refetchInterval === "function"
          ? (q) =>
              (opts.refetchInterval as (data: T | undefined) => number | false)(
                q.state.data,
              )
          : (opts.refetchInterval ?? false),
      placeholderData: opts.keepPreviousData ? keepPreviousData : undefined,
      ...(opts.retry !== undefined ? { retry: opts.retry } : {}),
      ...(opts.staleTime !== undefined ? { staleTime: opts.staleTime } : {}),
    };
  });

  // Fires onError/errorToast once per distinct failure — request() throws a
  // fresh error instance on every failed fetch, so reference identity is
  // enough to detect a new failure without a separate "seen" flag to reset.
  let reportedError: unknown = undefined;
  // Same identity-based dedup for onSuccess. TanStack's structural sharing
  // keeps the previous reference when a refetch returns equal data, so this
  // fires when the data changes, not on every tick of a poll.
  let reportedData: T | undefined = undefined;

  $effect(() => {
    if (query.error && query.error !== reportedError) {
      reportedError = query.error;
      const opts = optionsFn();
      opts.onError?.(query.error);

      if (opts.errorToast) toast.error(resolveApiError(query.error));
    }
  });

  $effect(() => {
    if (query.data !== undefined && query.data !== reportedData) {
      reportedData = query.data;
      optionsFn().onSuccess?.(query.data);
    }
  });

  return {
    get data() {
      return query.data ?? null;
    },
    get error() {
      return query.error ? resolveApiError(query.error) : null;
    },
    get loading() {
      return query.isPending;
    },
  };
}
