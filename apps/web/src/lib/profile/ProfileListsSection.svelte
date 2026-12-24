<script lang="ts">
  import { listPath } from "@loomkeep/shared/rules";
  import { type ListTile } from "#lib/profile/list-tile.js";

  import Carousel from "#lib/ui/Carousel.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ListFan from "#lib/lists/ListFan.svelte";
  import ListCoverGrid from "#lib/lists/ListCoverGrid.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { workCountLabel } from "#lib/constants/list-labels.js";
  import ProfileSectionHeading from "#lib/profile/ProfileSectionHeading.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    listTiles,
    selfManage,
    hasOwnLists,
    onCreateList,
  }: {
    listTiles: ListTile[];
    selfManage: boolean | undefined;
    hasOwnLists: boolean;
    onCreateList: () => void;
  } = $props();
</script>

{#if isUiV2()}
  {#snippet all()}
    {#if selfManage && hasOwnLists}
      <a href="/app/lists" class="link-accent">{m.common_view_all()}</a>
    {/if}
  {/snippet}
  <SideBlock title={m.common_lists()} action={all}>
    <Carousel
      items={listTiles}
      keyOf={(item) => item.key}
      label={m.common_lists()}
      gap="gap-6">
      {#snippet card(item)}
        {#if item.kind === "create"}
          <button
            type="button"
            onclick={onCreateList}
            class="bg-surface text-soft hover:bg-surface-2 hover:text-fg mt-2.5 flex h-37.5 w-28 flex-col items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors md:h-43.5 md:w-32">
            <Icon name="plus" class="h-5.5 w-5.5" />
            {m.common_create()}
          </button>
        {:else}
          <a
            href={listPath(item.list.id)}
            class="group focus-visible:outline-accent block w-max rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4">
            <span class="flex pl-1.5">
              <ListFan covers={item.list.previewImageUrls} />
            </span>
            <!-- As wide as its covers, however long its title. -->
            <span class="mt-3.5 block w-0 min-w-full">
              <b
                class="font-display line-clamp-2 text-[1.0625rem] leading-snug font-bold wrap-anywhere">
                {item.list.title}
              </b>
              <span class="text-dim mt-0.5 block text-sm">
                {item.list.role === "EDITOR"
                  ? m.list_owned_by_editor({
                      name: item.list.author.displayName,
                    })
                  : workCountLabel(item.list.itemCount)}
              </span>
            </span>
          </a>
        {/if}
      {/snippet}
    </Carousel>
  </SideBlock>
{:else}
  <section>
    <ProfileSectionHeading label={m.common_lists()}>
      {#snippet action()}
        {#if selfManage && hasOwnLists}
          <a href="/app/lists" class="btn-text group shrink-0">
            {m.common_manage()}
            <Icon
              name="arrow-right"
              class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>
        {/if}
      {/snippet}
    </ProfileSectionHeading>
    <div class="flex items-stretch gap-4">
      {#if selfManage && hasOwnLists}
        <a href="/app/lists" class="mt-2 hidden w-28 shrink-0 sm:w-32 md:block">
          <div
            class="card hover:border-accent text-dim hover:text-accent flex aspect-2/3 flex-col items-center justify-center gap-1.5 transition-colors">
            <Icon name="list" class="h-6 w-6" />
            <span class="text-xs font-semibold">{m.common_view_all()}</span>
          </div>
        </a>
      {/if}
      <div class="min-w-0 flex-1">
        <Carousel
          items={listTiles}
          keyOf={(item) => item.key}
          label={m.common_lists()}>
          {#snippet card(item)}
            {#if item.kind === "create"}
              <button
                type="button"
                onclick={onCreateList}
                class="w-28 self-start sm:w-32">
                <div
                  class="card text-dim hover:border-accent hover:text-accent flex aspect-2/3 flex-col items-center justify-center gap-1.5 border-dashed transition-colors">
                  <Icon name="plus" class="h-6 w-6" />
                  <span class="text-xs font-semibold">{m.common_create()}</span>
                </div>
              </button>
            {:else}
              <a href={listPath(item.list.id)} class="block w-28 sm:w-32">
                <div
                  class="card hover:border-accent overflow-hidden transition-colors">
                  <ListCoverGrid
                    images={item.list.previewImageUrls}
                    title={item.list.title} />
                </div>
                <p class="mt-1.5 truncate text-xs font-semibold">
                  {item.list.title}
                </p>
                {#if item.list.role === "EDITOR"}
                  <p class="text-dim text-micro truncate">
                    {m.list_owned_by_editor({
                      name: item.list.author.displayName,
                    })}
                  </p>
                {/if}
              </a>
            {/if}
          {/snippet}
        </Carousel>
      </div>
    </div>
  </section>
{/if}
