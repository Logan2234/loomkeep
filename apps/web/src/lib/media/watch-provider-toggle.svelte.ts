import { invalidate } from "#lib/api/invalidations.js";
import { createUserListToggle } from "#lib/auth/user-list-toggle.svelte.js";

/** Adds or removes one of the user's streaming services. */
export const createWatchProviderToggle = () =>
  createUserListToggle({
    field: "watchProviderIds",
    next: (current, id) =>
      current.includes(id)
        ? current.filter((picked) => picked !== id)
        : [...current, id],
    invalidates: invalidate.streamingServices(),
  });
