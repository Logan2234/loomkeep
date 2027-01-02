<script lang="ts">
  import SwapText from "#lib/ui/SwapText.svelte";
  import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import type { WorkDomain } from "@loomkeep/shared/catalog";
  import type { WorkAction } from "./work-action";

  // Where the viewer stands with the work, the only solid pill of the page:
  // it opens what can be done about it.
  let {
    domain,
    status,
    label,
    hint,
    icon,
    paused = false,
    actions = [],
  }: {
    domain: WorkDomain;
    status: string;
    label: string;
    hint?: string;
    /** In place of the status's own, e.g. the hourglass of a paused one. */
    icon?: IconName;
    /** Nothing seen for a while: shown at rest, whatever the status. */
    paused?: boolean;
    actions?: WorkAction[];
  } = $props();

  const look = $derived(STATUS_LOOKS[domain][status]);
  const TONES = {
    idle: "bg-[#f1efe9] text-[#15171d]",
    active: "bg-[#f5b841] text-[#1a1406]",
    paused: "bg-[#f1efe9] text-[#15171d]",
    done: "bg-[#5bd6a0] text-[#06281a]",
    dropped: "bg-[#f0647c] text-[#2b050c]",
  };
  const cls = $derived(
    `inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-bold ${TONES[paused ? "idle" : look.tone]}`,
  );
</script>

{#snippet face(open: boolean | null)}
  <SwapText text={label} icon={icon ?? look.icon} />
  {#if open !== null}
    <Icon
      name="chevron-down"
      class="h-3.5 w-3.5 transition-transform duration-150 motion-reduce:transition-none {open
        ? 'rotate-180'
        : ''}" />
  {/if}
{/snippet}

{#if actions.length === 0}
  <span class={cls} title={hint}>{@render face(null)}</span>
{:else}
  <Dropdown placement="bottom-start" class="min-w-56">
    {#snippet trigger({ open, toggle, onkeydown })}
      <button
        type="button"
        class="{cls} relative transition-[filter,scale,background-color,color] duration-200 after:absolute after:inset-x-0 after:-inset-y-1.5 hover:brightness-110 active:scale-[0.96]"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={m.work_status_change({ status: label })}
        title={hint}
        {onkeydown}
        onclick={toggle}>
        {@render face(open)}
      </button>
    {/snippet}
    {#snippet children({ close })}
      {#each actions as action (action.label)}
        <button
          role="menuitem"
          type="button"
          class="menu-item"
          title={action.hint}
          disabled={action.disabled}
          onclick={() => {
            close();
            action.onSelect();
          }}>
          <Icon name={action.icon} class="h-4 w-4" />
          {action.label}
        </button>
      {/each}
    {/snippet}
  </Dropdown>
{/if}
