<script lang="ts">
  import Icon from "#lib/ui/Icon.svelte";
  import { modKeyLabel } from "#lib/ui/mod-key.js";
  import { m } from "#lib/paraglide/messages.js";
  import { adminSearch } from "./admin-search.svelte";

  let {
    input = $bindable(),
    onescape,
    class: cls = "",
  }: {
    input?: HTMLInputElement;
    onescape?: () => void;
    class?: string;
  } = $props();

  const shortcut = `${modKeyLabel()} K`;
</script>

<div class="relative {cls}">
  <label for="admin-search" class="sr-only">
    {m.admin_search_placeholder()}
  </label>
  <Icon
    name="search"
    class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
  <input
    id="admin-search"
    type="search"
    autocomplete="off"
    enterkeyhint="search"
    bind:this={input}
    bind:value={adminSearch.query}
    class="input v2:bg-surface v2:border-transparent v2:text-[0.9375rem] py-2 pr-20 pl-9 text-sm"
    placeholder={m.admin_search_placeholder()}
    onkeydown={(event) => {
      if (event.key === "Escape") {
        adminSearch.query = "";
        input?.blur();
        onescape?.();
      }
    }} />
  <kbd
    class="text-dim v2:border-0 absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border px-1.5 text-xs md:block">
    {shortcut}
  </kbd>
</div>
