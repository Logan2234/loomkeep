<script lang="ts">
  // The search of Messages' lists. The input itself carries the field's
  // frame, as SettingsSearchField does, so keyboard focus rings the field.
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    value = $bindable(""),
    height = "h-9",
    label = m.chat_search_friends(),
    oninput,
  }: {
    value?: string;
    /** The field's height class: the sheet's is taller, for touch. */
    height?: string;
    label?: string;
    oninput?: () => void;
  } = $props();
</script>

<div class="relative">
  <Icon
    name="search"
    class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
  <input
    bind:value
    {oninput}
    enterkeyhint="search"
    aria-label={label}
    placeholder={label}
    class="input focus:border-accent v2:bg-hover v2:border-transparent v2:rounded-xl v2:text-base py-0 pl-9 text-sm transition-colors duration-150 {height}" />
</div>
