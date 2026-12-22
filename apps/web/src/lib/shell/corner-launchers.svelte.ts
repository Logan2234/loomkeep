import { auth } from "#lib/auth/auth.svelte.js";
import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
import { onboardingReplay } from "#lib/onboarding/onboarding-replay.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import { readStorage, writeStorage } from "#lib/ui/local-storage.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import * as env from "$app/env/public";

/**
 * The instance's feedback board (Quackback). Unset — a self-hosted instance,
 * by default — means no feedback launcher at all, and no third-party script
 * loaded.
 */
export const feedbackBoardUrl =
  env.PUBLIC_QUACKBACK_URL?.replace(/\/$/, "") || null;

/** Whether the feedback launcher belongs in the corner for this account. */
export function feedbackLauncherWanted(): boolean {
  return (
    !!feedbackBoardUrl && auth.isLoggedIn && auth.user?.feedbackWidget !== false
  );
}

/**
 * The bottom-right launchers (feedback, then Messages beside it) step aside
 * together: the compact shell has no free corner beside its tab bar, and side
 * panels and toasts sit in that same corner, and so does the fullscreen
 * welcome tour's main button.
 */
export function cornerLaunchersHidden(): boolean {
  return (
    layout.compact ||
    layout.openSidePanels > 0 ||
    toast.items.length > 0 ||
    (auth.isLoggedIn && !auth.user?.onboardedAt) ||
    onboardingReplay.active
  );
}

// Kept on the device, like the rest of the navigation's look.
class ChatBubbleState {
  hidden = $state(false);

  init(): void {
    this.hidden = readStorage(STORAGE_KEYS.chatBubbleHidden) === "true";
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    writeStorage(STORAGE_KEYS.chatBubbleHidden, String(hidden));
  }

  /** The V1 menu has no Messages: without the bubble, nothing would lead there. */
  get wanted(): boolean {
    return !this.hidden || !isUiV2();
  }
}

export const chatBubble = new ChatBubbleState();

/** Offered where there is a bubble, and a menu that lists Messages without it. */
export const chatBubbleSettingShown = (): boolean =>
  isUiV2() && appConfig.chatEnabled && !layout.compact;
