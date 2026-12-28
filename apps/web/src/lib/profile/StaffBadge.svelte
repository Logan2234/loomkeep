<script lang="ts">
  // Marks an instance administrator. On loomkeep.app the only one is the
  // developer of the app, hence the other name and mark there.
  import { m } from "#lib/paraglide/messages.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import BrandMark from "#lib/ui/BrandMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";

  let {
    variant = "pill",
    class: cls = "",
  }: {
    /** `icon` is the bare mark, for a row with no room for the word. */
    variant?: "pill" | "icon";
    class?: string;
  } = $props();

  const hosted = $derived(isHostedInstance());
  const label = $derived(hosted ? m.staff_badge_dev() : m.common_admin());
  const hint = $derived(
    hosted ? m.staff_badge_dev_hint() : m.staff_badge_admin_hint(),
  );
</script>

{#snippet mark()}
  {#if hosted}
    <BrandMark class="h-3.5 w-3.5 shrink-0" />
  {:else}
    <Icon name="shield" class="h-3.5 w-3.5 shrink-0" />
  {/if}
{/snippet}

{#if variant === "icon"}
  <span
    role="img"
    aria-label={hint}
    title={hint}
    class="text-fg inline-flex shrink-0 {cls}">
    {@render mark()}
  </span>
{:else}
  <span
    title={hint}
    class="text-fg inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-0.5 font-sans text-xs leading-tight font-bold tracking-normal {hosted
      ? 'border-accent/45 bg-accent/13'
      : 'border-border bg-surface-2'} {cls}">
    {@render mark()}
    {label}
  </span>
{/if}
