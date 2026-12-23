import { createUserListToggle } from "#lib/auth/user-list-toggle.svelte.js";
import { toggleDomainSelection } from "#lib/work/domain-availability.js";

/** Shared by the onboarding wizard and the settings tiles; refuses to turn the last domain off. */
export const createDomainToggle = () =>
  createUserListToggle({
    field: "enabledDomains",
    next: toggleDomainSelection,
  });
