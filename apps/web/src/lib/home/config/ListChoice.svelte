<script lang="ts">
  import { getEditableLists } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import ListCoverGrid from "#lib/lists/ListCoverGrid.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import ChoiceRows from "./ChoiceRows.svelte";

  let {
    listId,
    onchange,
  }: { listId: string | undefined; onchange: (listId: string) => void } =
    $props();

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
  const options = $derived(
    [...(listsQuery.data ?? [])]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((list) => ({
        value: list.id,
        label: list.title,
        hint:
          list.itemCount > 1
            ? m.lists_work_count_many({ count: list.itemCount })
            : m.lists_work_count_one({ count: list.itemCount }),
        images: list.previewImageUrls,
      })),
  );
</script>

{#if listsQuery.loading}
  <div class="skeleton h-46 rounded-[14px]"></div>
{:else if options.length === 0}
  <p class="text-dim text-sm">{m.home_list_content_config_none()}</p>
{:else}
  <ChoiceRows
    label={m.home_list_content_config_pick()}
    {options}
    value={listId}
    {onchange}>
    {#snippet leading(option)}
      <span class="block w-8 overflow-hidden rounded-md">
        <ListCoverGrid images={option.images} title={option.label} />
      </span>
    {/snippet}
  </ChoiceRows>
{/if}
