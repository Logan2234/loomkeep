import { updateMe } from "#lib/api/client.js";
import type { UserDto } from "#lib/api/generated/contracts.js";
import type { Invalidation } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { auth } from "./auth.svelte";

type UserListField = "enabledDomains" | "listenServices" | "watchProviderIds";

/**
 * Toggles an item of one of the user's own lists, optimistically.
 *
 * The displayed selection is the source of truth, not `auth.user` as the
 * server last sent it. Computing the next array from the server state lost
 * taps twice over on a slow connection — `createApiMutation` ignores a
 * `mutate()` made while one is in flight, and the state the next tap read was
 * still the pre-request one. Four tiles tapped in a row saved one domain.
 *
 * So a tap applies right away, and the burst's last state is replayed once
 * the in-flight save settles. A failure rolls back to the last selection the
 * server acknowledged.
 */
export function createUserListToggle<K extends UserListField>({
  field,
  next,
  invalidates,
}: {
  field: K;
  /** The list once `item` is toggled; `current` itself refuses the toggle. */
  next: (current: UserDto[K], item: UserDto[K][number]) => UserDto[K];
  invalidates?: Invalidation;
}) {
  let confirmed: UserDto[K] | null = null;
  let queued: UserDto[K] | null = null;

  const save = createApiMutation(() => ({
    mutate: (list: UserDto[K]) => updateMe({ [field]: list }),
    invalidates,
    onSuccess: (_user, list) => {
      confirmed = list;
      // updateMe() just replaced auth.user with the server's copy, which
      // predates whatever was tapped while the request was in flight.
      if (queued && auth.user) auth.user[field] = queued;
    },
    onError: () => {
      queued = null;
      if (auth.user && confirmed) auth.user[field] = confirmed;
      confirmed = null;
    },
  }));

  $effect(() => {
    if (save.loading || !queued) return;
    const list = queued;
    queued = null;
    save.mutate(list);
  });

  return {
    get error() {
      return save.error;
    },
    get saving() {
      return save.loading;
    },
    toggle(item: UserDto[K][number]): void {
      const user = auth.user;
      if (!user) return;

      const current = user[field];
      const list = next(current, item);
      if (list === current) return;

      confirmed ??= current;
      user[field] = list;

      if (save.loading) queued = list;
      else save.mutate(list);
    },
  };
}
