import { skipOnboardingStep } from "#lib/api/gamification.js";
import { invalidate } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { useOnboardingChecklist } from "#lib/gamification/onboarding-checklist.svelte.js";
import { afterNavigate } from "$app/navigation";
import type { OnboardingStepKey } from "@loomkeep/shared/contracts";
import { deriveStepViews } from "./onboarding-checklist";

/** The checklist as both shells open it: a popover, or the phone's drawer. */
export function useChecklistPanel() {
  let open = $state(false);

  // A step's own link is a normal client-side navigation, not a call made
  // here: nothing else closes the panel once it lands, since its component
  // stays mounted across the route change.
  afterNavigate(() => {
    open = false;
  });

  const checklist = useOnboardingChecklist();
  const steps = $derived(
    checklist.data ? deriveStepViews(checklist.data.steps) : [],
  );

  const skipMut = createApiMutation(() => ({
    mutate: (key: OnboardingStepKey) => skipOnboardingStep(key),
    invalidates: invalidate.onboarding(),
  }));

  return {
    get open() {
      return open;
    },
    set open(value: boolean) {
      open = value;
    },
    get steps() {
      return steps;
    },
    get done() {
      return steps.filter((s) => s.state !== "locked" && s.state !== "current")
        .length;
    },
    skip: (key: OnboardingStepKey) => skipMut.mutate(key),
    /** The step being skipped. */
    get busyKey() {
      return skipMut.loading ? (skipMut.variables ?? null) : null;
    },
  };
}
