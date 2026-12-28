<script lang="ts">
  import { getAdminUserLibrary } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import {
    BOOK_STATUS_LABELS,
    GAME_STATUS_LABELS,
    MEDIA_STATUS_META,
    MUSIC_STATUS_LABELS,
    PODCAST_STATUS_LABELS,
  } from "#lib/constants/status-labels.js";
  import {
    DATE_LONG_OPTIONS,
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

<Modal {title} badge={total} description={owner} onclose={onClose}>
  {#if query.loading}
    <div class="space-y-2" aria-label={m.common_loading()}>
      <div class="skeleton h-14 rounded-lg"></div>
      <div class="skeleton h-14 rounded-lg"></div>
    </div>
  {:else if query.error}
    <Banner variant="error">{query.error}</Banner>
  {:else if query.data.length === 0}
    <p class="text-dim py-4 text-center text-sm">{m.common_no_results()}.</p>
  {:else}
    <ul class="space-y-0">
      {#each query.data as entry (entry.id)}
        <li
          class="border-border flex items-center gap-3.5 rounded-none border border-x-0 border-t-0 border-b-0 p-2 px-0 py-2.5 text-base not-first:border-t">
          {#if entry.imageUrl}
            <img
              src={entry.imageUrl}
              alt=""
              loading="lazy"
              class="bg-surface-2 h-14 w-10 shrink-0 rounded object-cover"
              decoding="async" />
          {:else}
            <div class="bg-surface-2 h-14 w-10 shrink-0 rounded"></div>
          {/if}
          <div class="min-w-0 flex-1">
            {#if entry.href}
              <a
                href={entry.href}
                class="text-fg block truncate font-semibold hover:underline">
                {entry.title}
              </a>
            {:else}
              <span class="text-fg block truncate font-semibold">
                {entry.title}
              </span>
            {/if}
            <p class="text-soft text-sm">
              {m.admin_user_work_line({
                status: statusLabel(entry.status),
                date: formatDate(entry.addedAt, DATE_LONG_OPTIONS),
              })}
            </p>
          </div>
          {#if entry.favorite}
            <span class="text-btn shrink-0">
              <Icon name="star" class="h-4.5 w-4.5 fill-current" />
              <span class="sr-only">{m.common_favorite()}</span>
            </span>
          {/if}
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
