<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { getPodcastBacklog } from "#lib/api/podcasts.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import type { LibraryFilters } from "#lib/library/library-filters.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber, formatRuntime } from "#lib/ui/format.js";
  import type { PodcastStatus } from "@loomkeep/shared/enums";

  // The episodes waiting in the shows listed: pressed, it keeps only the late
  // ones, then gives the others back.
  let { filters }: { filters: LibraryFilters } = $props();

  const params = $derived({ ...filters.pileParams, extra: null });
  const query = createApiQuery(() => ({
    key: keys.library.pile("PODCASTS", params),
    fetch: () =>
      getPodcastBacklog({
        query: params.query,
        favorite: params.favoritesOnly,
        statuses: params.statuses as PodcastStatus[],
      }),
    keepPreviousData: true,
  }));

  const late = $derived(filters.backlog === "LATE");
  const figure = $derived.by(() => {
    const { episodes = 0, minutes, estimated } = query.data ?? {};
    if (episodes === 0) return null;
    const count =
      episodes === 1
        ? m.podcast_backlog_one({ count: 1 })
        : m.podcast_backlog_many({ count: formatNumber(episodes) });
    return minutes
      ? `${count}, ${estimated ? "~" : ""}${formatRuntime(minutes)}`
      : count;
  });
</script>

{#if late || figure}
  <button
    type="button"
    class="ink-link text-fg relative font-semibold after:absolute after:inset-x-0 after:-inset-y-3"
    aria-pressed={late}
    title={late ? undefined : m.library_backlog_late_hint()}
    onclick={() => (filters.backlog = late ? null : "LATE")}>
    {late ? m.podcast_backlog_show_all() : figure}
  </button>
{/if}
