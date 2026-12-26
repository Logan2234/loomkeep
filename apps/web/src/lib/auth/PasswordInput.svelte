<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { tick } from "svelte";
  import Icon from "../ui/Icon.svelte";

  let {
    value = $bindable(""),
    id,
    placeholder,
    name,
    ariaLabel,
    required = false,
    minlength,
    maxlength,
    autocomplete,
    enterkeyhint,
    class: extraClass = "",
  }: {
    value?: string;
    id?: string;
    placeholder?: string;
    name?: string;
    ariaLabel?: string;
    required?: boolean;
    minlength?: number;
    maxlength?: number;
    autocomplete?: "current-password" | "new-password";
    enterkeyhint?:
      "enter" | "done" | "go" | "next" | "previous" | "search" | "send";
    class?: string;
  } = $props();

  const isV2 = isUiV2();
  let visible = $state(false);
  let input = $state<HTMLInputElement | null>(null);

  let cover = $state<HTMLElement | null>(null);

  // The letters show from the left as the bar crosses the eye (V2): a cover of
  // the field's own colour slides off them.
  async function toggle() {
    visible = !visible;
    if (!visible || !input || !cover || prefersReducedMotion()) return;
    cover.style.background = getComputedStyle(input).backgroundColor;
    await tick();
    cover.animate?.([{ scale: "1 1" }, { scale: "0 1" }], {
      duration: 340,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
    });
  }
</script>

<div class="relative">
  <input
    bind:this={input}
    type={visible ? "text" : "password"}
    class="input pr-10 {extraClass}"
    {id}
    {name}
    aria-label={ariaLabel}
    {placeholder}
    {required}
    {minlength}
    {maxlength}
    {autocomplete}
    {enterkeyhint}
    bind:value />
  {#if isV2}
    <span
      bind:this={cover}
      class="pointer-events-none absolute inset-y-1.5 right-11 left-2 origin-right scale-0"
      aria-hidden="true"></span>
  {/if}
  <button
    type="button"
    class="text-dim hover:text-fg v2:inset-y-2 v2:right-2 v2:w-8 v2:rounded-md v2:hover:bg-surface-2 absolute inset-y-0 right-0 flex w-9 items-center justify-center transition-colors"
    aria-label={visible ? m.common_password_hide() : m.common_password_show()}
    onclick={toggle}>
    {#if isV2}
      <svg
        viewBox="0 0 24 24"
        class="eye h-4.5 w-4.5"
        class:open={visible}
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path
          d="M2.7 13a2 2 0 0 1 0-2C4.7 7.5 8 5.5 12 5.5s7.3 2 9.3 5.5a2 2 0 0 1 0 2c-2 3.5-5.3 5.5-9.3 5.5S4.7 16.5 2.7 13Z" />
        <circle cx="12" cy="12" r="3" />
        <path class="bar" d="M3.5 3.5l17 17" />
      </svg>
    {:else}
      <Icon name={visible ? "eye-off" : "eye"} class="h-4 w-4" />
    {/if}
  </button>
</div>

<style>
  .eye circle {
    transform-origin: center;
    transform-box: fill-box;
    transition: scale 260ms var(--ease-pop, ease-out);
  }

  .bar {
    stroke-dasharray: 25;
    stroke-dashoffset: 25;
    transition: stroke-dashoffset 260ms cubic-bezier(0.2, 0, 0, 1);
  }

  .open circle {
    scale: 0.72;
  }

  .open .bar {
    stroke-dashoffset: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .eye * {
      transition: none;
    }
  }

  :global(.a11y-reduce-motion) .eye * {
    transition: none;
  }
</style>
