<script lang="ts">
  // The "Œuvres" tab as a list: the sheet's and the full-screen page's.
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { getWorkThreads } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import type { WorkThreadRef } from "#lib/chat/chat.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import ChatSearchField from "./ChatSearchField.svelte";
  import { matchingWorkThreads } from "./conversation-presentation";
  import ChatWorksEmpty from "./ChatWorksEmpty.svelte";
  import ChatWorkRow from "./ChatWorkRow.svelte";

  let {
    active = null,
    mode = "full",
    onselect,
  }: {
    active?: WorkThreadRef | null;
    mode?: "panel" | "full" | "sheet";
    onselect: (work: WorkThreadRef) => void;
  } = $props();

  const v2 = isUiV2();

  const threadsQuery = createApiQuery(() => ({
    key: keys.chat.workThreads(),
    fetch: getWorkThreads,
  }));
  const threads = $derived(threadsQuery.data ?? []);
  let search = $state("");
  const shown = $derived(matchingWorkThreads(threads, search));
</script>

{#if threadsQuery.loading}
  <div class="flex flex-col gap-1 px-2" aria-hidden="true">
    {#each [0, 1, 2, 3] as row (row)}
      <div class="flex items-center gap-3 px-3 py-2">
        <span class="bg-surface-2 h-[54px] w-9 animate-pulse rounded-md"></span>
        <span class="flex flex-1 flex-col gap-2">
          <span class="bg-surface-2 h-3 w-2/3 animate-pulse rounded"></span>
          <span class="bg-surface-2 h-2.5 w-full animate-pulse rounded"></span>
        </span>
      </div>
    {/each}
  </div>
{:else if threads.length === 0}
  <ChatWorksEmpty />
{:else}
  {#if v2}
    <div class={mode === "full" ? "" : "px-4 pb-1.5"}>
      <ChatSearchField
        bind:value={search}
        label={m.reviews_search()}
        height="h-11.5" />
    </div>
  {/if}
  <div
    class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 {mode ===
    'full'
      ? 'v2:px-0'
      : ''}">
    {#each shown as thread (`${thread.targetType}:${thread.targetId}`)}
      <ChatWorkRow
        {thread}
        active={active?.targetType === thread.targetType &&
          active.targetId === thread.targetId}
        onselect={(t) =>
          onselect({ targetType: t.targetType, targetId: t.targetId })} />
    {:else}
      <p class="text-dim px-3 py-6 text-center text-sm">
        {m.common_no_results()}
      </p>
    {/each}
  </div>
{/if}
