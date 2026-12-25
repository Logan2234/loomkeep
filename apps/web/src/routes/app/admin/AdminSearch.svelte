<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { tick, type Snippet } from "svelte";
  import AdminSearchField from "./AdminSearchField.svelte";
  import AdminSearchResults from "./AdminSearchResults.svelte";
  import { adminSearch } from "./admin-search.svelte";

  let { pathname, children }: { pathname: string; children: Snippet } =
    $props();

  let input = $state<HTMLInputElement>();
  // The V2 only keeps a field on its overview, which draws it itself: called
  // from another page, it opens above that page until it is left.
  const v2 = isUiV2();
  const onOverview = $derived(v2 && pathname === "/app/admin");
  let called = $state(false);
  const fieldShown = $derived(!v2 || (!onOverview && called));
  const searching = $derived(!!adminSearch.query.trim());

  afterNavigate(() => {
    adminSearch.query = "";
    called = false;
  });

  async function shortcutKey(event: KeyboardEvent) {
    if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey))
      return;
    event.preventDefault();
    called = true;
    await tick();
    const field =
      input ?? document.querySelector<HTMLInputElement>("input#admin-search");
    field?.focus();
    field?.select();
  }
</script>

<svelte:window onkeydown={shortcutKey} />

{#if onOverview}
  {@render children()}
{:else}
  {#if fieldShown}
    <AdminSearchField
      bind:input
      class="mb-6 max-w-xl"
      onescape={() => (called = false)} />
  {/if}
  {#if searching}
    <AdminSearchResults
      onclear={() => {
        adminSearch.query = "";
        input?.focus();
      }} />
  {/if}
  <div hidden={searching}>{@render children()}</div>
{/if}
