<script lang="ts">
  // The "⋯" of a saga, in the V2's list and on a work's page.
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    label,
    disabled,
    onclick,
  }: {
    label: string;
    /** Every work already out is finished. */
    disabled: boolean;
    onclick: () => void;
  } = $props();
</script>

<Dropdown placement="bottom-end" role="menu" class="min-w-52">
  {#snippet trigger({ open, toggle, onkeydown })}
    <button
      type="button"
      class="btn-icon h-10 w-10"
      aria-label={m.common_more_actions()}
      aria-haspopup="menu"
      aria-expanded={open}
      {onkeydown}
      onclick={toggle}>
      <Icon name="dots-horizontal" class="h-4.5 w-4.5" />
    </button>
  {/snippet}
  {#snippet children({ close })}
    <button
      type="button"
      role="menuitem"
      class="menu-item disabled:pointer-events-none disabled:opacity-50"
      {disabled}
      onclick={() => {
        close();
        onclick();
      }}>
      <Icon name="check-check" class="h-4 w-4" />
      {label}
    </button>
  {/snippet}
</Dropdown>
