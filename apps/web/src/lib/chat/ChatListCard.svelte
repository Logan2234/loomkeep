<script lang="ts">
  import { listPath } from "@loomkeep/shared/rules";
  import type { MessageListDto } from "#lib/api/generated/contracts.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { workCountLabel } from "#lib/constants/list-labels.js";
  import ListFan from "#lib/lists/ListFan.svelte";
  import { m } from "#lib/paraglide/messages.js";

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
</script>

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
