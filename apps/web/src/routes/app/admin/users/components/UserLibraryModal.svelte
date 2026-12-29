<script lang="ts">
  import { getAdminUserLibrary } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import LiftTile from "#lib/work/LiftTile.svelte";
  import {
    BOOK_STATUS_LABELS,
    GAME_STATUS_LABELS,
    MEDIA_STATUS_META,
    MUSIC_STATUS_LABELS,
    PODCAST_STATUS_LABELS,
  } from "#lib/constants/status-labels.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { AdminUserLibraryKind } from "@loomkeep/shared/contracts";

  let {
    userId,
    kind,
    title,
    owner,
    count,
    onClose,
  }: {
    userId: string;
    kind: AdminUserLibraryKind;
    title: string;
    /** Whose works, and how many in all. */
    owner: string;
    count: number;
    onClose: () => void;
  } = $props();

  const query = createPagedQuery(() => ({
    key: keys.admin.userLibrary(userId, kind),
    fetch: (page) => getAdminUserLibrary(userId, kind, page),
  }));

  function statusLabel(status: string): string {
    const labels: Record<string, string> =
      kind === "games"
        ? GAME_STATUS_LABELS
        : kind === "books"
          ? BOOK_STATUS_LABELS
          : kind === "music"
            ? MUSIC_STATUS_LABELS
            : kind === "podcasts"
              ? PODCAST_STATUS_LABELS
              : Object.fromEntries(
                  Object.entries(MEDIA_STATUS_META).map(([key, meta]) => [
                    key,
                    meta.label,
                  ]),
                );
    return labels[status] ?? status;
  }
</script>

{#snippet total()}
  <span class="text-dim text-base font-normal">{formatNumber(count)}</span>
{/snippet}

<Modal {title} badge={total} description={owner} wide={true} onclose={onClose}>
  {#if query.loading}
    <div
      class="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-5"
      aria-label={m.common_loading()}>
      {#each { length: 5 } as _, i (i)}
        <div class="skeleton aspect-2/3 rounded-[11px]"></div>
      {/each}
    </div>
  {:else if query.error}
    <Banner variant="error">{query.error}</Banner>
  {:else if query.data.length === 0}
    <p class="text-dim py-4 text-center text-sm">{m.common_no_results()}.</p>
  {:else}
    <ul class="grid grid-cols-3 items-start gap-x-3 gap-y-4 sm:grid-cols-5">
      {#each query.data as entry (entry.id)}
        <li>
          {#snippet favorite()}
            {#if entry.favorite}
              <span
                class="text-accent absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/70">
                <Icon name="star" class="h-3.5 w-3.5 fill-current" />
                <span class="sr-only">{m.common_favorite()}</span>
              </span>
            {/if}
          {/snippet}
          {#snippet status()}
            <span class="text-soft mt-0.5 block text-xs">
              {m.admin_user_work_line({
                status: statusLabel(entry.status),
                date: formatDate(entry.addedAt, DATE_MEDIUM_OPTIONS),
              })}
            </span>
          {/snippet}
          <LiftTile
            href={entry.href}
            title={entry.title}
            imageUrl={entry.imageUrl}
            square={kind === "music" || kind === "podcasts"}
            overlay={favorite}
            meta={status} />
        </li>
      {/each}
    </ul>
    {#if query.hasNextPage}
      <button
        type="button"
        class="btn btn-ghost btn-sm mt-3 w-full"
        disabled={query.isFetchingNextPage}
        onclick={() => query.fetchNextPage()}>
        {m.common_load_more()}
      </button>
    {/if}
  {/if}
</Modal>
