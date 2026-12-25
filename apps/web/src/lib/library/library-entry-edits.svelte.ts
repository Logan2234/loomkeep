import { invalidate } from "#lib/api/invalidations.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import type { PagedResult, SavedViewDomain } from "@loomkeep/shared/contracts";
import { useQueryClient, type InfiniteData } from "@tanstack/svelte-query";
import type { LibraryBulkActions, LibraryInlineEdit } from "./library-view";

/**
 * Toggles an entry's favorite flag, shown at once in the library's list. Its
 * pages come from the query cache, not a deep $state: flipping
 * `entry.favorite` in place wouldn't re-render. The cached pages are patched
 * instead, and put back if the save fails.
 */
export function createFavoriteToggle<T extends { favorite: boolean }>({
  domain,
  keyOf,
  setFavorite,
}: {
  domain: () => SavedViewDomain;
  keyOf: (entry: T) => string;
  setFavorite: (entry: T, next: boolean) => Promise<unknown>;
}) {
  const queryClient = useQueryClient();

  function patch(key: string, favorite: boolean) {
    queryClient.setQueriesData<InfiniteData<PagedResult<T>>>(
      { queryKey: keys.library.browseDomain(domain()) },
      (data) =>
        data?.pages
          ? {
              ...data,
              pages: data.pages.map((p) => ({
                ...p,
                items: p.items.map((e) =>
                  keyOf(e) === key ? { ...e, favorite } : e,
                ),
              })),
            }
          : data,
    );
  }

  const favoriteMut = createApiMutation(() => ({
    mutate: ({ entry, next }: { entry: T; next: boolean }) =>
      setFavorite(entry, next),
    onError: (_err, { entry, next }) => patch(keyOf(entry), !next),
    errorToast: true,
  }));

  return (entry: T, next: boolean) => {
    patch(keyOf(entry), next);
    favoriteMut.mutate({ entry, next });
  };
}

const SAVED_MS = 1600;

type EntryAction = Parameters<LibraryInlineEdit<unknown>["save"]>[1];

/**
 * Edits one entry from its row or its shortcuts. It goes through the bulk
 * endpoint too, so completing a series in place marks its episodes exactly as
 * the selection bar would.
 */
export function createEntryEdit<T>({
  bulk,
  keyOf,
}: {
  bulk: () => LibraryBulkActions | undefined;
  keyOf: (entry: T) => string;
}) {
  let saved = $state<LibraryInlineEdit<T>["saved"]>(null);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;

  const editMut = createApiMutation(() => ({
    mutate: ({ entry, action }: { entry: T; action: EntryAction }) =>
      bulk()!.update({ ids: [keyOf(entry)], ...action }),
    invalidates: invalidate.library(),
    errorToast: true,
    onSuccess: (_result, { entry, action }) => {
      clearTimeout(savedTimer);
      saved = {
        key: keyOf(entry),
        field: action.status !== undefined ? "status" : "ownership",
      };
      savedTimer = setTimeout(() => (saved = null), SAVED_MS);
    },
  }));

  return {
    get saved() {
      return saved;
    },
    save(entry: T, action: EntryAction) {
      editMut.mutate({ entry, action });
    },
  };
}
