<script lang="ts">
  import type { MyListDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { getEditableLists } from "#lib/api/lists.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { listShareable, matchingTitle } from "#lib/chat/attachments.js";
  import { workCountLabel } from "#lib/constants/list-labels.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import ListFan from "#lib/lists/ListFan.svelte";
  import ChatPicker from "./ChatPicker.svelte";

  let {
    query,
    peerName,
    onpick,
    oncancel,
  }: {
    /** What follows `/list `. */
    query: string;
    peerName: string;
    onpick: (list: MyListDto) => void;
    oncancel: () => void;
  } = $props();

  const listsQuery = createApiQuery(() => ({
    key: keys.lists.editable(),
    fetch: getEditableLists,
  }));
  const lists = $derived(
    (listsQuery.data ?? []).filter((list) => matchingTitle(list.title, query)),
  );

  let picker = $state<{ handleKey: (event: KeyboardEvent) => boolean } | null>(
    null,
  );

  export function handleKey(event: KeyboardEvent): boolean {
    return picker?.handleKey(event) ?? false;
  }
</script>

<ChatPicker
  bind:this={picker}
  items={lists}
  key={(list) => list.id}
  label={m.chat_list_picker()}
  title={m.chat_list_picker()}
  empty={listsQuery.loading ? m.common_loading() : m.chat_list_empty()}
  disabled={(list) => !listShareable(list)}
  {onpick}
  {oncancel}>
  {#snippet row(list)}
    <span class="flex w-19 shrink-0 pl-1">
      <ListFan covers={list.previewImageUrls.slice(0, 3)} card="37px" />
    </span>

    <span class="min-w-0 flex-1">
      <span class="block truncate text-base font-semibold">
        {list.title}
      </span>
      <span class="text-soft block truncate text-sm">
        {listShareable(list)
          ? `${workCountLabel(list.itemCount)}${
              list.kind === "RANKED" ? `, ${m.home_list_ranked()}` : ""
            }`
          : m.chat_list_private({ name: peerName })}
      </span>
    </span>

    {#if !listShareable(list)}
      <Icon name="lock" class="text-dim h-4.5 w-4.5 shrink-0" />
    {/if}
  {/snippet}
</ChatPicker>
