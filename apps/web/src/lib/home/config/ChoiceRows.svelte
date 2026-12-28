<script lang="ts" generics="T extends string, O extends Row<T>">
  // One choice among several, a line each: names that would be cut side by
  // side, and as many as there are.
  import { matchingTitle } from "#lib/chat/attachments.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";
  import type { Row } from "./choice-row";

  let {
    label,
    options,
    value,
    onchange,
    leading,
  }: {
    label: string;
    options: O[];
    value: T | undefined;
    onchange: (value: T) => void;
    /** Before the name: a cover, an icon. */
    leading?: Snippet<[O]>;
  } = $props();

  /** From here on, a field narrows them. */
  const SEARCHED_FROM = 9;
  let search = $state("");
  const shown = $derived(
    options.filter((option) => matchingTitle(option.label, search)),
  );
</script>

{#if options.length >= SEARCHED_FROM}
  <input
    type="search"
    class="input bg-bg mb-2"
    aria-label={m.common_search()}
    placeholder={m.common_search()}
    bind:value={search} />
{/if}
<div
  role="group"
  aria-label={label}
  class="bg-bg max-h-80 overflow-y-auto rounded-[14px]">
  {#each shown as option (option.value)}
    {@const on = option.value === value}
    <button
      type="button"
      aria-pressed={on}
      class="group/row hover:bg-surface-2 after:bg-border relative flex min-h-11.5 w-full items-center gap-3 px-3.5 py-1.5 text-left transition-colors duration-150 after:absolute after:inset-x-3.5 after:bottom-0 after:h-px last:after:hidden {on
        ? 'font-semibold'
        : ''}"
      onclick={() => onchange(option.value)}>
      {#if leading}
        <span
          class="shrink-0 transition-[scale,rotate] duration-250 ease-(--ease-pop) group-hover/row:scale-110 group-hover/row:-rotate-3 motion-reduce:transition-none">
          {@render leading(option)}
        </span>
      {/if}
      <span
        class="min-w-0 flex-1 transition-[translate] duration-200 group-hover/row:translate-x-0.5 motion-reduce:transition-none">
        <span class="block">{option.label}</span>
        {#if option.hint}
          <span class="text-dim block text-sm font-normal">{option.hint}</span>
        {/if}
      </span>
      <span
        class="text-accent transition-[opacity,scale] duration-200 ease-(--ease-pop) motion-reduce:transition-none {on
          ? ''
          : 'scale-50 opacity-0'}">
        <Icon name="check" class="h-5 w-5" />
      </span>
    </button>
  {:else}
    <p class="text-dim px-3.5 py-3 text-sm">{m.common_no_results()}</p>
  {/each}
</div>
