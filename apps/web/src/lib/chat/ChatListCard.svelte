<script lang="ts">
  import { listPath } from "@loomkeep/shared/rules";
  import type { MessageListDto } from "#lib/api/generated/contracts.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import {
    LIST_VISIBILITY_LABEL,
    workCountLabel,
  } from "#lib/constants/list-labels.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ListFan from "#lib/lists/ListFan.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { MESSAGE_LIST_WORKS } from "@loomkeep/shared/contracts";

  let { list }: { list: MessageListDto } = $props();

  const ranked = $derived(list.kind === "RANKED");
  const byline = $derived.by(() => {
    const works = workCountLabel(list.itemCount);
    if (list.mine)
      return ranked
        ? m.chat_list_ranked_by_you({ works })
        : m.chat_list_owned_you({ works });
    const by = { works, name: list.ownerName };
    return ranked ? m.chat_list_ranked_by(by) : m.chat_list_owned(by);
  });
  // Five slots: the first five works, or four and what's left counted.
  const overflow = $derived(list.itemCount > MESSAGE_LIST_WORKS);
  const shown = $derived(
    overflow ? list.works.slice(0, MESSAGE_LIST_WORKS - 1) : list.works,
  );
</script>

{#if isUiV2()}
  <a
    href={listPath(list.id)}
    class="group bg-surface-2 text-fg block w-84 max-w-full overflow-hidden rounded-[20px] p-4 no-underline"
    onclick={() => chat.close()}>
    <span class="flex justify-center pt-2 pb-1">
      <ListFan covers={list.works.map((work) => work.imageUrl)} card="84px" />
    </span>
    <b
      class="font-display mt-3.5 line-clamp-2 block text-xl leading-6 font-extrabold">
      {list.title}
    </b>
    <span
      class="mt-1 flex items-baseline justify-between gap-3 text-[0.90625rem]">
      <span class="text-soft min-w-0 truncate">
        {byline}
      </span>
      <span class="link-accent shrink-0">{m.chat_list_open()}</span>
    </span>
  </a>
{:else}
  <!-- A film strip of the list's first works, numbered when it's a ranking. -->
  <a
    href={listPath(list.id)}
    class="border-border bg-surface text-fg hover:border-accent flex w-72 max-w-full flex-col gap-2 rounded-2xl border p-3 no-underline transition-[border-color,transform] duration-150 hover:-translate-y-px motion-reduce:transition-none"
    onclick={() => chat.close()}>
    <span class="flex items-center justify-between gap-2">
      <span
        class="text-accent text-micro font-mono font-bold tracking-wider uppercase">
        {ranked ? m.chat_list_ranked() : m.chat_list_collection()} · {list.itemCount}
      </span>
      <span
        class="bg-surface-2 text-dim rounded-full px-2 py-0.5 text-[0.7rem] font-bold">
        {LIST_VISIBILITY_LABEL[list.visibility]}
      </span>
    </span>
    <span class="font-display text-[1.05rem] leading-tight font-extrabold">
      {list.title}
    </span>
    {#if list.works.length > 0}
      <span class="grid grid-cols-5 gap-1.5">
        {#each shown as work, i (i)}
          <span class="relative overflow-hidden rounded-md">
            <Poster
              src={work.imageUrl}
              title={work.title}
              alt=""
              caption={false} />
            {#if ranked}
              <span
                class="bg-accent text-accent-fg absolute top-1 left-1 rounded px-1 font-mono text-[0.62rem] font-bold">
                {i + 1}
              </span>
            {/if}
          </span>
        {/each}
        {#if overflow}
          <span
            class="bg-surface-2 text-dim grid aspect-2/3 place-items-center rounded-md font-mono text-xs font-bold">
            +{list.itemCount - shown.length}
          </span>
        {/if}
      </span>
    {/if}
    <span class="text-dim text-micro font-mono">
      {m.chat_list_footer({
        by: list.mine
          ? m.chat_list_by_you()
          : m.chat_list_by({ name: list.ownerName }),
        date: formatDate(list.updatedAt, { day: "2-digit", month: "2-digit" }),
      })}
    </span>
  </a>
{/if}
