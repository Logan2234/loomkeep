<script lang="ts">
  // What a long press on a work's poster offers on a phone, without opening
  // its page: adding it, listing it, sharing it.
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { workKindLabel } from "#lib/chat/conversation-presentation.js";
  import { workDomain } from "#lib/chat/work-library.js";
  import { quickAddDomain } from "#lib/library/quick-add.js";
  import AddToListModal from "#lib/lists/AddToListModal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Drawer from "#lib/ui/Drawer.svelte";
  import { joinMeta } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { parseWorkPath } from "@loomkeep/shared/rules";
  import { useQueryClient } from "@tanstack/svelte-query";
  import Poster from "./Poster.svelte";
  import ShareWorkModal from "./ShareWorkModal.svelte";
  import StatusLine from "./StatusLine.svelte";

  let {
    work,
    adult = false,
    onclose,
  }: {
    work: MessageWorkDto;
    /** An 18+ title: it never becomes a card in a conversation. */
    adult?: boolean;
    onclose: () => void;
  } = $props();

  const domain = $derived(quickAddDomain(parseWorkPath(work.href)!));
  const queryClient = useQueryClient();
  let opened = $state<"list" | "share" | null>(null);
  // Its first list gives the work an id, before its page is asked again.
  let listedId = $state<string | null>(null);

  // The page's own query: adding waits for it, since adding a work already
  // followed would send it back to the start.
  const detailQuery = createApiQuery(() => ({
    key: domain.key,
    fetch: domain.fetch,
    errorToast: true,
  }));
  const view = $derived(
    detailQuery.data ? domain.view(detailQuery.data) : null,
  );

  // Listing stores the work: its cached page still says it isn't.
  function onListed(id: string) {
    listedId = id;
    void queryClient.invalidateQueries({ queryKey: domain.key });
  }

  const addMut = createApiMutation(() => ({
    mutate: () => domain.add(detailQuery.data, domain.statuses[0].value),
    invalidates: invalidate.libraryEntry(domain.key),
    successToast: m.library_added_toast(),
    onSuccess: onclose,
    errorToast: true,
  }));
</script>

{#if opened === "list"}
  <AddToListModal
    targetType={domain.listType}
    targetId={listedId ?? view?.targetId ?? null}
    href={work.href}
    {onListed}
    onClose={onclose} />
{:else if opened === "share"}
  <ShareWorkModal {work} sendable={!adult} {onclose} />
{:else}
  <Drawer {onclose} zIndex={60} label={work.title}>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      <a
        href={work.href}
        class="flex items-center gap-3 px-5 pb-1"
        onclick={onclose}>
        <span class="w-10 shrink-0 overflow-hidden rounded">
          <Poster
            src={work.imageUrl}
            title={work.title}
            alt=""
            caption={false} />
        </span>
        <span class="min-w-0">
          <span class="block truncate font-semibold">{work.title}</span>
          <span class="text-dim block truncate text-sm">
            <StatusLine
              status={view?.status
                ? {
                    domain: workDomain(work.kind),
                    status: view.status,
                    movie: work.kind === "MOVIE",
                  }
                : null}
              text={joinMeta(workKindLabel(work.kind), work.year)} />
          </span>
        </span>
      </a>
      <div class="flex flex-col" data-menu-sheet role="menu">
        {#if !view?.status}
          <button
            role="menuitem"
            class="menu-item"
            disabled={!view || addMut.loading}
            onclick={() => addMut.mutate()}>
            <Icon name="plus" class="h-4 w-4" />
            {m.library_add()}
          </button>
        {/if}
        <button
          role="menuitem"
          class="menu-item"
          onclick={() => (opened = "list")}>
          <Icon name="list" class="h-4 w-4" />
          {m.add_to_list_button()}
        </button>
        <button
          role="menuitem"
          class="menu-item"
          onclick={() => (opened = "share")}>
          <Icon name="share" class="h-4 w-4" />
          {m.common_share()}
        </button>
      </div>
    </div>
  </Drawer>
{/if}
