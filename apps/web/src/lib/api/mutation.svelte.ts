// Resolves mutation errors before they reach templates and invalidates what
// the mutation touched once it settles, failed or not.
import { toast } from "#lib/ui/toast-store.svelte.js";
import { createMutation, useQueryClient } from "@tanstack/svelte-query";
import type { Invalidation } from "./invalidations";
import { bannerMessage, fieldError } from "./validation-messages";

interface ApiMutationOptions<TArgs, TData> {
  mutate: (args: TArgs) => Promise<TData>;
  // Local update, close a modal, navigate. `args` is what `mutate()` was
  // called with — useful for a message the response body doesn't carry.
  onSuccess?: (data: TData, args: TArgs) => void;
  /**
   * What the mutation touched, from `invalidate` (invalidations.ts): refetched
   * once it settles, failure included, since a mutation of several calls can
   * fail after an earlier one went through.
   */
  invalidates?: Invalidation;
  /**
   * Success message, via m() — never a hardcoded literal. A function reads
   * the response/args for a message the fixed string can't express.
   */
  successToast?: string | ((data: TData, args: TArgs) => string);
  /** Clear `error` when `mutate()` is called. Default `true`. */
  resetErrorOnRun?: boolean;
  // Fields already shown via fieldError() under an input — suppresses the
  // duplicate banner message and is also the source for `fieldErrors`.
  coveredFields?: string[];
  /**
   * Extra side effect on failure (`args` as for onSuccess); the error is
   * resolved either way.
   */
  onError?: (err: unknown, args: TArgs) => void;
  /** Surface the error as a toast in addition to `error`. Default `false`. */
  errorToast?: boolean;
}

function sameArgs(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function createApiMutation<TArgs = void, TData = unknown>(
  optionsFn: () => ApiMutationOptions<TArgs, TData>,
) {
  const queryClient = useQueryClient();

  const mutation = createMutation<TData, Error, TArgs>(() => {
    const opts = optionsFn();
    return {
      mutationFn: opts.mutate,
      onSuccess: (data: TData, args: TArgs) => {
        opts.onSuccess?.(data, args);

        const message =
          typeof opts.successToast === "function"
            ? opts.successToast(data, args)
            : opts.successToast;
        if (message) toast.success(message);
      },
      onSettled: () => {
        for (const key of opts.invalidates ?? []) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      },
      onError: (err: unknown, args: TArgs) => {
        opts.onError?.(err, args);

        if (opts.errorToast) {
          const message = bannerMessage(err, opts.coveredFields ?? []);
          if (message) toast.error(message);
        }
      },
    };
  });

  return {
    // The same call made again while it is pending is a double submission
    // and is dropped; a different one (another field of the same entry) is
    // sent alongside it. `loading`, `error` and `variables` follow the latest.
    mutate(args: TArgs) {
      if (mutation.isPending && sameArgs(mutation.variables, args)) return;
      if (optionsFn().resetErrorOnRun ?? true) mutation.reset();
      mutation.mutate(args);
    },
    /** For a caller that waits for the answer; rejects with the raw error. */
    mutateAsync(args: TArgs): Promise<TData> {
      return mutation.mutateAsync(args);
    },
    // Clears `error`/`data` without running anything — e.g. when a dialog
    // reopens and a previous attempt's error shouldn't linger.
    reset() {
      mutation.reset();
    },
    get data() {
      return mutation.data ?? null;
    },
    get error() {
      if (!mutation.error) return null;
      return bannerMessage(mutation.error, optionsFn().coveredFields ?? []);
    },
    get loading() {
      return mutation.isPending;
    },
    /**
     * Args of the in-flight (or last) mutate() call — e.g. to tell which of
     * several identical buttons triggered it.
     */
    get variables() {
      return mutation.variables;
    },
    get fieldErrors() {
      const coveredFields = optionsFn().coveredFields ?? [];
      const result: Record<string, string> = {};

      for (const field of coveredFields) {
        const message = fieldError(mutation.error, field);
        if (message) result[field] = message;
      }

      return result;
    },
  };
}
