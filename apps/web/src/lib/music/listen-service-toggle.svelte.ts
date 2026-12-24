import { createUserListToggle } from "#lib/auth/user-list-toggle.svelte.js";
import { LISTEN_SERVICES } from "@loomkeep/shared/contracts";

/** Adds or removes one of the user's music services. */
export const createListenServiceToggle = () =>
  createUserListToggle({
    field: "listenServices",
    // Kept in display order, so the album page reads it as is.
    next: (current, service) =>
      LISTEN_SERVICES.filter((s) =>
        s === service ? !current.includes(s) : current.includes(s),
      ),
  });
