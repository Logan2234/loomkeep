<script lang="ts">
  // "Œuvres partagées": every work a conversation passed around, once each,
  // last shared first — straight from the cards its messages keep.
  import type { ConversationWorkDto } from "#lib/api/generated/contracts.js";
  import { getConversationWorks } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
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
  description={m.chat_shared_with({ name: peerName })}
  {onclose}>
  {#if worksQuery.data && worksQuery.data.length > 0}
    <div class="flex flex-col">
      {#each months as month (month.label)}
        <h3
          class="text-soft mt-4 mb-0.5 block items-center gap-2 font-sans text-sm font-semibold tracking-normal normal-case first-letter:uppercase">
          {month.label}
        </h3>
        <ul
          class="mt-2 mb-2 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-x-3 gap-y-4">
          {#each month.works as work (work.href)}
            <ChatSharedWorkRow {work} {peerName} />
          {/each}
        </ul>
      {/each}
    </div>
  {:else if worksQuery.loading}
    <ul
      class="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3"
      aria-busy="true">
      {#each [0, 1, 2] as i (i)}
        <li class="skeleton aspect-2/3 rounded-xl"></li>
      {/each}
    </ul>
  {:else}
    <p class="text-dim py-4 text-center text-sm">
      {m.chat_shared_works_empty()}
    </p>
  {/if}
</Modal>
