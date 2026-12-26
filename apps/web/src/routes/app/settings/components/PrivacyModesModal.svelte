<script lang="ts">
  // The three modes, one at a time: what changes from one to the next pops.
  import { m } from "#lib/paraglide/messages.js";
  import {
    ACCESS,
    ACCESS_OPTIONS,
    PRIVACY_RULES,
  } from "#lib/social/privacy-options.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import type { ProfileAccess } from "@loomkeep/shared/enums";
  import { untrack } from "svelte";
  import { backOut } from "svelte/easing";
  import { scale } from "svelte/transition";

  let { current, onclose }: { current: ProfileAccess; onclose: () => void } =
    $props();

  const reduced = prefersReducedMotion();
  let mode = $state(untrack(() => current));

  const MARK = {
    yes: { icon: "check", tone: "bg-success/15 text-success" },
    partly: { icon: "check", tone: "bg-accent/15 text-accent" },
    no: { icon: "x", tone: "bg-danger/15 text-danger" },
  } as const;
</script>

<Modal title={m.settings_privacy_modes_title()} wide {onclose}>
  <SegmentedControl
    class="w-full [&>button]:flex-1 [&>button]:justify-center"
    label={m.settings_privacy_mode()}
    options={ACCESS_OPTIONS.map(({ id, label }) => ({ value: id, label }))}
    value={mode}
    onChange={(next) => (mode = next)} />
  <!-- As tall as the longest of the three, so that nothing below moves. -->
  <div class="mt-4 mb-3 grid">
    {#each ACCESS as access (access.id)}
      <p
        class="text-soft col-start-1 row-start-1 transition-opacity duration-150 {access.id ===
        mode
          ? ''
          : 'opacity-0'}"
        aria-hidden={access.id !== mode}>
        {access.desc}
      </p>
    {/each}
  </div>
  <ul class="bg-bg divide-border divide-y rounded-[14px] px-4">
    {#each PRIVACY_RULES as rule, i (i)}
      {@const { allows, note } = rule.modes[mode]}
      {@const { icon, tone } = MARK[allows]}
      <li class="flex min-h-11 items-center gap-3 py-1.5">
        {#key `${allows} ${note?.()}`}
          <span
            in:scale={{
              duration: reduced ? 0 : 300,
              start: 0.5,
              easing: backOut,
            }}
            class="grid h-6.5 w-6.5 shrink-0 place-items-center rounded-lg {tone}">
            <Icon name={icon} class="h-4 w-4" />
          </span>
        {/key}
        <span class="min-w-0 flex-1">{rule.action()}</span>
        <span class="text-dim text-right text-sm">
          {note?.() ?? (allows === "no" ? m.common_no() : "")}
          {#if allows === "yes" && !note}
            <span class="sr-only">{m.common_yes()}</span>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
</Modal>
