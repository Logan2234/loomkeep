<script lang="ts">
  import { listPath } from "@loomkeep/shared/rules";
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { listComparator } from "#lib/lists/list-sort.js";

  import { getEditableLists } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import ListCoverGrid from "#lib/lists/ListCoverGrid.svelte";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";

  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ListFan from "#lib/lists/ListFan.svelte";
  import { bodyOf } from "#lib/home/sizing.js";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.myLists;

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
  const lists = $derived(
    (listsQuery.data ?? [])
      .filter((list) => !widget.config?.ownOnly || list.role === "OWNER")
      .sort(listComparator(widget.config?.sort ?? "recent")),
  );

  type EditableList = (typeof lists)[number];
  const works = (list: EditableList) => {
    const count = list.itemCount;
    const label =
      count > 1 ? m.home_works_many({ count }) : m.home_works_one({ count });
    return list.kind === "RANKED"
      ? m.home_works_ranked({ works: label })
      : label;
  };
  const body = $derived(bodyOf(size));
  const fanned = $derived(body.width >= 380 && body.height >= 150);
  const shown = $derived(Math.min(lists.length, Math.floor(body.width / 165)));
  const columnWidth = $derived((body.width - (shown - 1) * 16) / shown);
  /** The covers take the height the title and the count leave them. */
  const fanCard = $derived(
    Math.floor(Math.min(116, (body.height - 66) / 1.5, columnWidth / 2.15)),
  );
  const ROW = 64;

  const count = (n: number) =>
    `${n} ${n > 1 ? m.lists_works_plural() : m.lists_works_singular()}`;
</script>

<WidgetShell icon={def.icon} title={def.title()} href="/app/lists">
  {#if !listsQuery.loading && lists.length === 0}
    <div class="flex h-full flex-col items-center justify-center gap-2">
      <p class="text-dim text-center text-sm">{m.lists_none_yet()}</p>
      <a href="/app/lists" class="btn btn-ghost btn-sm">
        {m.lists_create_button()}
      </a>
    </div>
  {:else if isUiV2() && !listsQuery.loading && fanned}
    <ul class="grid auto-cols-fr grid-flow-col gap-4">
      {#each lists.slice(0, shown) as list (list.id)}
        <li class="min-w-0">
          <a href={listPath(list.id)} class="group block">
            <span class="flex pl-1.5">
              <ListFan
                covers={list.previewImageUrls.slice(0, 3)}
                card={`${fanCard}px`} />
            </span>
            <b class="mt-3 block truncate text-[0.9375rem] leading-5.5">
              {list.title}
            </b>
            <span class="text-soft block truncate text-sm">{works(list)}</span>
          </a>
        </li>
      {/each}
    </ul>
  {:else if isUiV2() && !listsQuery.loading}
    <ul class="flex flex-col">
      {#each lists.slice(0, Math.max(1, Math.floor(body.height / ROW))) as list (list.id)}
        <li>
          <a
            href={listPath(list.id)}
            class="group flex h-16 items-center gap-3.5">
            <span class="flex w-16 shrink-0 pl-1">
              <ListFan covers={list.previewImageUrls.slice(0, 3)} card="31px" />
            </span>
            <span class="min-w-0">
              <span
                class="group-hover:text-accent line-clamp-2 leading-5 font-semibold transition-colors duration-150">
                {list.title}
              </span>
              <span class="text-soft block truncate text-sm">
                {works(list)}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <PosterRail
      label={def.title()}
      items={lists}
      keyOf={(list) => list.id}
      info={(list) => ({
        href: listPath(list.id),
        title: list.title,
        imageUrl: list.previewImageUrls[0] ?? null,
        subtitle: count(list.itemCount),
      })}
      {size}
      metaHeight={16}
      loading={listsQuery.loading}
      emptyArt="list"
      empty={m.lists_none_yet()}>
      {#snippet image(list)}
        <ListCoverGrid images={list.previewImageUrls} title={list.title} />
      {/snippet}
      {#snippet meta(list)}
        <p class="timecode text-micro truncate">{count(list.itemCount)}</p>
      {/snippet}
    </PosterRail>
  {/if}
</WidgetShell>
