<script lang="ts">
  // "Œuvres partagées": every work a conversation passed around, once each,
  // last shared first — straight from the cards its messages keep.
  import type { ConversationWorkDto } from "#lib/api/generated/contracts.js";
  import { getConversationWorks } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Modal from "#lib/ui/Modal.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import ChatSharedWorkRow from "./ChatSharedWorkRow.svelte";

  let {
    conversationId,
    peerName,
    onclose,
  }: {
    conversationId: string;
    peerName: string;
    onclose: () => void;
  } = $props();

  const v2 = isUiV2();

  const worksQuery = createApiQuery(() => ({
    key: keys.chat.works(conversationId),
    fetch: () => getConversationWorks(conversationId),
  }));

  // A ledger by month of sharing, latest first as the list comes.
  const months = $derived.by(() => {
    const out: { label: string; works: ConversationWorkDto[] }[] = [];
    for (const work of worksQuery.data ?? []) {
      const label = formatDate(work.sharedAt, {
        month: "long",
        year: "numeric",
      });
      const last = out.at(-1);
      if (last?.label === label) last.works.push(work);
      else out.push({ label, works: [work] });
    }
    return out;
  });
</script>

<Modal
  title={m.chat_shared_works()}
  description={v2 ? m.chat_shared_with({ name: peerName }) : undefined}
  {onclose}>
  {#if worksQuery.data && worksQuery.data.length > 0}
    <div class="flex flex-col">
      {#each months as month (month.label)}
        <h3
          class="text-dim text-micro v2:block v2:text-soft v2:mt-4 v2:font-sans v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case v2:first-letter:uppercase mt-2.5 mb-0.5 flex items-center gap-2 font-mono tracking-widest uppercase first:mt-0">
          {month.label}
          <span class="bg-border v2:hidden h-px flex-1"></span>
        </h3>
        <ul
          class={v2
            ? "mt-2 mb-2 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-x-3 gap-y-4"
            : "flex flex-col"}>
          {#each month.works as work (work.href)}
            <ChatSharedWorkRow {work} {peerName} />
          {/each}
        </ul>
      {/each}
    </div>
  {:else if worksQuery.loading}
    {#if v2}
      <ul
        class="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3"
        aria-busy="true">
        {#each [0, 1, 2] as i (i)}
          <li class="skeleton aspect-2/3 rounded-xl"></li>
        {/each}
      </ul>
    {:else}
      <ul class="flex flex-col" aria-busy="true">
        {#each [0, 1, 2, 3] as i (i)}
          <li
            class="border-surface-2 flex items-center gap-3 border-b py-2.5 last:border-b-0">
            <span
              class="bg-surface-2 h-[57px] w-[38px] animate-pulse rounded-[5px]"
            ></span>
            <span class="flex flex-1 flex-col gap-2">
              <span class="bg-surface-2 h-3.5 w-36 animate-pulse rounded"
              ></span>
              <span class="bg-surface-2 h-2.5 w-20 animate-pulse rounded"
              ></span>
            </span>
            <span class="bg-surface-2 h-2.5 w-16 animate-pulse rounded"></span>
            <span class="bg-surface-2 h-7 w-7 animate-pulse rounded-full"
            ></span>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <p class="text-dim py-4 text-center text-sm">
      {m.chat_shared_works_empty()}
    </p>
  {/if}
</Modal>
