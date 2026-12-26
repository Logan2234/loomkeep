<script lang="ts">
  import CountUp from "#lib/ui/CountUp.svelte";
  import Icon from "#lib/ui/Icon.svelte";

  // An admin figure with its context below, leading to the page that explains it
  // when there is one.
  let {
    href,
    value,
    label,
    hint,
    tone = "plain",
    compact = false,
  }: {
    href?: string;
    value: string;
    label: string;
    hint?: string;
    /** What the number asks for: nothing, a look, or an action. */
    tone?: "plain" | "warning" | "danger";
    /** For a value in words: a date, a delay. */
    compact?: boolean;
  } = $props();

  const TONE = {
    plain: "",
    warning: "text-warning",
    danger: "text-danger",
  };
</script>

<svelte:element
  this={href ? "a" : "div"}
  {href}
  class="figure-tile relative block {href
    ? 'hover:bg-surface-2 pr-9 transition-[background-color,transform] duration-150 active:scale-[0.98] motion-reduce:transition-none'
    : ''}">
  <span
    class="font-display block leading-tight font-extrabold tracking-tight {compact
      ? 'text-[1.375rem]'
      : 'text-[1.75rem]'} {TONE[tone]}">
    <CountUp text={String(value)} />
  </span>
  <span class="mt-0.5 block">{label}</span>
  {#if hint}<span class="text-dim block text-sm">{hint}</span>{/if}
  {#if href}
    <Icon
      name="chevron-right"
      class="text-dim absolute top-4 right-3 h-4 w-4" />
  {/if}
</svelte:element>
