<script lang="ts">
  // A library's filter-by-title field, the same in its works and sagas
  // views: beside the view switch on a wide screen, under the header on a
  // phone (where the "/" shortcut has no keyboard to come from).
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "../ui/Icon.svelte";

  let {
    value,
    oninput,
    input = $bindable(null),
    placeholder = m.library_filter_placeholder(),
    shortcut = true,
  }: {
    value: string;
    oninput: (value: string) => void;
    /** The field itself, for "/" and the phone's magnifier to focus. */
    input?: HTMLInputElement | null;
    placeholder?: string;
    /** False where "/" isn't bound to it. */
    shortcut?: boolean;
  } = $props();

  const v2 = isUiV2();

  function clear() {
    oninput("");
    input?.focus();
  }
</script>

<div
  class="v2:md:w-auto v2:md:flex-1 v2:lg:max-w-72 relative min-w-0 flex-1 md:w-72 md:flex-none">
  <span
    class="text-dim pointer-events-none absolute inset-y-0 left-3 flex items-center">
    <Icon name="search" class="h-4.5 w-4.5" />
  </span>
  <input
    bind:this={input}
    type="search"
    name="query"
    aria-label={placeholder}
    enterkeyhint="search"
    {placeholder}
    {value}
    oninput={(e) => oninput(e.currentTarget.value)}
    class="input v2:border-transparent v2:bg-hover pl-10 text-ellipsis {layout.compact
      ? v2 && value
        ? 'pr-10'
        : ''
      : 'pr-9'}" />
  {#if v2 && value}
    <button
      type="button"
      class="text-dim hover:text-fg absolute inset-y-0 right-0 grid w-10 place-items-center transition-[color,transform] active:scale-90"
      aria-label={m.common_clear()}
      onclick={clear}>
      <Icon name="x" class="h-4 w-4" />
    </button>
  {/if}
  {#if shortcut && !layout.compact && !value}
    <kbd
      class="border-border text-dim pointer-events-none absolute inset-y-0 right-3 my-auto h-fit rounded border px-1.5 font-mono text-[0.68rem]"
      aria-hidden="true">
      /
    </kbd>
  {/if}
</div>
