<script lang="ts">
  import { parseWorkPath } from "@loomkeep/shared/rules";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { keys } from "#lib/api/keys.js";
  import { resolveLink } from "#lib/api/links.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import BootSplash from "#lib/shell/BootSplash.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import QuickAddPanel from "#lib/library/QuickAddPanel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { readSharedLink } from "#lib/share/share-link.js";

  const { link, searchTerm } = readSharedLink(page.url.searchParams);
  const searchHref = `/app/search?query=${encodeURIComponent(searchTerm)}`;

  const resolved = createApiQuery(() => ({
    key: keys.links.resolve(link ?? ""),
    fetch: () => resolveLink(link!),
    enabled: link !== null,
  }));

  const target = $derived(resolved.data?.match?.href ?? null);
  // A work gets the quick-add panel (UX-09); any other page opens as is.
  const quickAdd = $derived(target !== null && parseWorkPath(target) !== null);
  const settled = $derived(
    link === null || resolved.error !== null || resolved.data !== null,
  );
  const unrecognized = $derived(settled && !target && !searchTerm);

  let query = $state("");
  function search(event: SubmitEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    void goto(`/app/search?query=${encodeURIComponent(query.trim())}`);
  }

  $effect(() => {
    if (quickAdd) return;
    if (target) void goto(target, { replace: true });
    else if (settled && searchTerm) void goto(searchHref, { replace: true });
  });
</script>

{#if quickAdd}
  <div class="mx-auto w-full max-w-md px-4 py-6 md:py-10">
    <QuickAddPanel href={target!} link={link!} shared />
  </div>
{:else if unrecognized && isUiV2()}
  <div class="mx-auto w-full max-w-xl px-5 py-14 md:px-8 md:py-24">
    <h1
      class="font-display text-3xl leading-tight font-extrabold tracking-tight text-balance">
      {m.share_unknown_title()}
    </h1>
    <p class="text-soft mt-2.5 leading-relaxed">
      {m.share_unrecognized_body()}
    </p>
    <form role="search" class="mt-6 flex gap-2.5" onsubmit={search}>
      <div class="relative min-w-0 flex-1">
        <Icon
          name="search"
          class="text-dim pointer-events-none absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2" />
        <input
          type="search"
          name="query"
          enterkeyhint="search"
          class="input bg-surface h-13 border-transparent pl-11 text-ellipsis"
          aria-label={m.search_title_cta()}
          placeholder={m.search_placeholder_all()}
          bind:value={query} />
      </div>
      <button class="btn btn-primary h-13" disabled={!query.trim()}>
        {m.common_search_action()}
      </button>
    </form>
  </div>
{:else if unrecognized}
  <div class="mx-auto flex h-full max-w-2xl items-center px-5 py-10 md:px-8">
    <EmptyState>
      <p class="font-display text-fg text-lg font-bold">
        {m.share_unrecognized_title()}
      </p>
      <p class="mt-2">{m.share_unrecognized_body()}</p>
      <a class="btn btn-primary mt-5" href="/app/search">
        {m.search_title_cta()}
      </a>
    </EmptyState>
  </div>
{:else}
  <BootSplash message={m.share_resolving()} class="min-h-[70svh]" />
{/if}
