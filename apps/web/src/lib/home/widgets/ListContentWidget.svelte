<script lang="ts">
  import { listPath } from "@loomkeep/shared/rules";
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { getMyList } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import CoverShelf from "../CoverShelf.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import PosterRail from "../PosterRail.svelte";
  import type { Snippet } from "svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.listContent;
  const listId = $derived(widget.config?.listId);

  // Same cache entry as the list's own page, so an edit there shows here.
  const listQuery = createApiQuery(() => ({
    key: keys.lists.detail(listId ?? ""),
    fetch: () => getMyList(listId!),
    enabled: !!listId,
  }));
  type ListItem = Awaited<ReturnType<typeof getMyList>>["items"][number];
  const list = $derived(listQuery.data);
  const ranked = $derived(list?.kind === "RANKED");
  const rankOf = $derived(
    new Map(list?.items.map((item, index) => [item.id, index + 1])),
  );
</script>

{#snippet rank(item: ListItem)}
  {@const place = rankOf.get(item.id)}
  <b
    class="font-display w-6 shrink-0 text-center text-[1.7rem] leading-8 font-extrabold {place ===
    1
      ? 'text-accent'
      : 'text-soft'}">
    {place}
  </b>
{/snippet}

<!-- The rank stands as tall as it can beside its cover. -->
{#snippet rankedCard(item: ListItem, _height: number, usual: Snippet)}
  {@const place = rankOf.get(item.id)}
  <div class="flex items-start">
    <b
      class="font-display -mr-1 self-end pb-7 text-[6.5rem] leading-[0.78] font-extrabold tracking-[-0.05em] {place ===
      1
        ? 'text-accent'
        : 'text-(--surface-2-hover)'}">
      {place}
    </b>
    {@render usual()}
  </div>
{/snippet}

<WidgetShell
  icon={def.icon}
  title={list?.title ?? def.title()}
  href={list ? listPath(list.id) : undefined}
  tag={isUiV2() && ranked ? m.home_list_ranked() : undefined}
  linkLabel={m.home_list_content_see_list()}>
  {#if !listId}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {m.home_list_content_unset()}
    </p>
  {:else if listQuery.error}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {m.home_list_content_missing()}
    </p>
  {:else if isUiV2()}
    <CoverShelf
      display={widget.config?.display}
      label={list?.title ?? def.title()}
      items={list?.items ?? []}
      keyOf={(item) => item.id}
      itemOf={({ target }) => ({
        href: target?.href ?? null,
        title: target?.title ?? "—",
        imageUrl: target?.imageUrl ?? null,
      })}
      {size}
      loading={listQuery.loading}
      emptyArt="list"
      empty={m.home_list_content_empty()}
      lead={ranked ? rank : undefined}
      customCard={ranked ? rankedCard : undefined} />
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={list?.title ?? def.title()}
      items={list?.items ?? []}
      keyOf={(item) => item.id}
      info={(item) => ({
        href: item.target?.href ?? null,
        title: item.target?.title ?? "—",
        imageUrl: item.target?.imageUrl ?? null,
      })}
      {size}
      loading={listQuery.loading}
      emptyArt="list"
      empty={m.home_list_content_empty()} />
  {/if}
</WidgetShell>
