<script lang="ts" module>
  /** How a bar draws its tabs: the same for a link, Messages and Alerts. */
  export interface NavTabLook {
    root: string;
    rootActive: string;
    slot: string;
    slotActive: string;
    glow: string;
  }

  // Séance signature: a "ticket stub" bar — the active tab punches up through
  // the line, sitting in a lit amber notch.
  export const STUB_LOOK: NavTabLook = {
    // The label grows with the system font up to 130%, then holds: four
    // labels side by side have no room for more, and the icon stays.
    root: "flex-1 gap-1 text-[min(0.6875rem,14.3px)]",
    rootActive: "text-accent -translate-y-1.5",
    slot: "h-9 w-9",
    slotActive:
      "bg-accent text-accent-fg shadow-[0_4px_14px_-2px_var(--accent)]",
    glow: "bg-accent/25 -top-1 h-8 w-8",
  };
</script>

<script lang="ts">
  import { popWhen } from "#lib/ui/pop.js";
  import { page } from "$app/state";
  import Icon from "#lib/ui/Icon.svelte";
  import { scrollUpOnReselect } from "#lib/shell/navigation.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  let {
    href,
    onclick,
    icon,
    label,
    ariaLabel,
    active = false,
    look = STUB_LOOK,
    badge,
    glyph,
    ...rest
  }: {
    href?: string;
    onclick?: (event: MouseEvent) => void;
    icon: IconName;
    label: string;
    ariaLabel?: string;
    active?: boolean;
    look?: NavTabLook;
    /** Over the icon's corner. */
    badge?: Snippet;
    /** Drawn in place of the icon, e.g. the account's avatar. */
    glyph?: Snippet;
  } & Omit<HTMLButtonAttributes, "onclick" | "children" | "class"> = $props();

  const rootClass = $derived(
    `relative flex min-w-0 flex-col items-center font-semibold transition-[translate,color] duration-200 ${look.root} ${active ? look.rootActive : "text-dim"}`,
  );
</script>

{#snippet face()}
  {#if active && look.glow}
    <span
      class="pointer-events-none absolute rounded-full blur-md {look.glow}"
      aria-hidden="true"></span>
  {/if}
  <span
    use:popWhen={active}
    class="nav-slot relative grid place-items-center rounded-full transition-colors {look.slot} {active
      ? glyph
        ? 'ring-accent ring-offset-surface ring-2 ring-offset-2'
        : look.slotActive
      : ''}">
    {#if glyph}{@render glyph()}{:else}<Icon name={icon} class="h-5 w-5" />{/if}
    {@render badge?.()}
  </span>
  <!-- Dropped to screen readers only under 360px, where labels would run into
       each other: the icon and the accessible name stay. The current tab keeps
       its label, to say where you are. -->
  <span class="w-full truncate px-0.5 {active ? '' : 'max-[359px]:sr-only'}">
    {label}
  </span>
{/snippet}

{#if href}
  <a
    {href}
    aria-current={active ? "page" : undefined}
    aria-label={ariaLabel}
    onclick={(event) => scrollUpOnReselect(event, href, page.url)}
    class={rootClass}>
    {@render face()}
  </a>
{:else}
  <button
    type="button"
    {...rest}
    {onclick}
    aria-label={ariaLabel}
    class={rootClass}>
    {@render face()}
  </button>
{/if}
