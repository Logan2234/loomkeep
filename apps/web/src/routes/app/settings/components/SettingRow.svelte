<script lang="ts">
  import { page } from "$app/state";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Snippet } from "svelte";
  import { fly } from "svelte/transition";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import SavedIndicator from "./SavedIndicator.svelte";

  /** Just enough of createApiMutation()'s surface to drive a row. */
  interface RowMutation {
    loading: boolean;
    data: unknown;
    error: string | null;
  }

  let {
    label,
    heading = false,
    description,
    icon,
    mutation,
    error,
    saving = false,
    anchor,
    controlId,
    control,
    children,
  }: {
    label: string;
    /** The row names the whole block under it, rather than one control. */
    heading?: boolean;
    description?: string;
    icon?: IconName;
    /**
     * The mutation this row's control drives. Wiring it is what makes the
     * saving/saved pill and the error line appear — pass it and the row needs
     * nothing else.
     */
    mutation?: RowMutation;
    /** A local validation message, shown the same way as a server one. */
    error?: string | null;
    /** For rows whose save doesn't go through a single mutation. */
    saving?: boolean;
    /**
     * The row's id in the settings search index (see nav.ts). A result that
     * matched this control links straight to it, and the row flashes once on
     * arrival so it is obvious which one was meant.
     */
    anchor?: string;
    /**
     * The id of the control this row labels. Set it for a row built around an
     * input: the label then really labels it, and the description is wired up
     * as `{controlId}-description` for the control's `aria-describedby`.
     */
    controlId?: string;
    control?: Snippet;
    /** Extra content under the label, full width (a list, a preview). */
    children?: Snippet;
  } = $props();

  const reduced = prefersReducedMotion();

  const rowError = $derived(error ?? mutation?.error ?? null);

  // `mutation.data` stays set after a success, so the pill is driven by the
  // transition to a new value rather than by its presence.
  const SAVED_FLASH_MS = 2500;
  let saved = $state(false);
  let lastData: unknown = undefined;
  let primed = false;

  $effect(() => {
    const data = mutation?.data ?? null;
    if (!primed) {
      primed = true;
      lastData = data;
      return;
    }
    if (data === lastData) return;
    lastData = data;
    if (data === null) return; // a reset(), not a success

    saved = true;
    const timer = setTimeout(() => (saved = false), SAVED_FLASH_MS);
    return () => clearTimeout(timer);
  });

  const saveState = $derived<"idle" | "saving" | "saved">(
    saving || mutation?.loading
      ? "saving"
      : saved && !rowError
        ? "saved"
        : "idle",
  );
</script>

<div
  id={anchor}
  use:flashAnchor={{ anchor: anchor ?? "", hash: page.url.hash }}
  class="setting-row v2:py-3.5 py-4 first:pt-0 last:pb-0">
  <!-- The text keeps a readable width: a control too wide to sit beside it
       (a segmented control, a combobox, on a phone) drops below instead of
       squeezing it to a word per line. -->
  <div
    class="v2:items-center flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
    <div class="v2:items-center flex min-w-0 flex-1 basis-56 items-start gap-3">
      {#if icon}
        <span class="setting-mark">
          <Icon
            name={icon}
            class="text-dim v2:text-soft v2:mt-0 mt-0.5 h-5 w-5 shrink-0" />
        </span>
      {/if}
      <div class="min-w-0">
        {#if !label}
          <!-- What follows says it. -->
        {:else if heading}
          <h2 class="setting-title">{label}</h2>
        {:else if controlId}
          <label class="block font-semibold" for={controlId}>{label}</label>
        {:else}
          <p class="font-semibold">{label}</p>
        {/if}
        {#if description}
          <p
            class="text-dim v2:text-soft v2:text-[0.9375rem] text-sm"
            id={controlId ? `${controlId}-description` : undefined}>
            {description}
          </p>
        {/if}
      </div>
    </div>
    {#if control}
      <div
        class="v2:max-sm:ml-0 v2:max-sm:items-start ml-auto flex shrink-0 flex-col items-end gap-2.5 {saveState ===
        'idle'
          ? 'v2:gap-0'
          : ''}">
        {@render control()}
        <SavedIndicator state={saveState} />
      </div>
    {/if}
  </div>

  {#if children}
    <div class="v2:empty:mt-0 mt-3">{@render children()}</div>
  {/if}

  {#if rowError}
    <p
      class="text-danger mt-2 text-sm"
      transition:fly={{ y: reduced ? 0 : -4, duration: reduced ? 0 : 160 }}>
      {rowError}
    </p>
  {/if}
</div>
