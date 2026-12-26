<script lang="ts">
  import { DAY_MS } from "#lib/ui/date.js";
  import { isGhost } from "@loomkeep/shared/rules";
  import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
  import { useQueryClient } from "@tanstack/svelte-query";

  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";

  import { listLibrary, watchEpisode } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { tapFeedback } from "#lib/native/haptics.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { MEDIA_SYNTHETIC_STATUS } from "@loomkeep/shared/contracts";

  import CoverShelf from "../CoverShelf.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { entryPct, epCode, mediaHref, stepShort } from "./media";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.resume;

  // "DORMANT" is resolved server-side — filtering the watching list here
  // would miss the shows past its first page, which are exactly the old ones.
  const dormantQuery = createApiQuery(() => ({
    key: keys.library.dormant(),
    fetch: () =>
      listLibrary({
        statuses: [MEDIA_SYNTHETIC_STATUS.DORMANT],
        types: ["SERIES", "ANIME"],
      }).then((r) => r.items),
    enabled: !!auth.user,
  }));

  // The most recently left aside first: the likeliest to be picked up again.
  // Ghosts stay in the library's own filter: months-old shows crowd out the
  // ones you'd actually resume.
  const lastWatched = (e: LibraryEntryDto) =>
    e.lastWatchedAt ? new Date(e.lastWatchedAt).getTime() : 0;
  const dormant = $derived(
    (dormantQuery.data ?? [])
      .filter((e) => !isGhost(e))
      .sort((a, b) => lastWatched(b) - lastWatched(a)),
  );

  const pausedDays = (e: LibraryEntryDto) =>
    Math.floor((Date.now() - lastWatched(e)) / DAY_MS);

  const queryClient = useQueryClient();
  const resumeMut = createApiMutation(() => ({
    // Busy until the list knows the next episode: a second tap would mark the
    // same one again.
    mutate: async (entry: LibraryEntryDto) => {
      await watchEpisode(entry.progress!.nextEpisode!.episodeId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.library.dormant() }),
        queryClient.invalidateQueries({ queryKey: keys.library.watching() }),
      ]);
    },
    invalidates: invalidate.all(
      invalidate.library(),
      invalidate.earnings(auth.user?.username ?? ""),
    ),
    onSuccess: tapFeedback,
    errorToast: true,
  }));
  function resume(entry: LibraryEntryDto) {
    if (entry.progress?.nextEpisode) resumeMut.mutate(entry);
  }
</script>

<WidgetShell
  icon={def.icon}
  title={def.title()}
  href="/app/media"
  linkLabel={m.common_see_more()}>
  {#if isUiV2()}
    <CoverShelf
      label={def.title()}
      items={dormant}
      keyOf={(e) => e.id}
      itemOf={(e) => {
        const next = e.progress?.nextEpisode;
        const { title, coverUrl } = e.mediaItem;
        const count = pausedDays(e);
        return {
          href: mediaHref(e.mediaItem),
          title,
          imageUrl: coverUrl,
          detail: stepShort(e),
          rowDetail:
            count > 1
              ? m.home_since_days_many({ count })
              : m.home_since_days_one({ count }),
          badge: m.home_days_short({ count }),
          progress: {
            value: entryPct(e),
            label: m.common_selection_summary({
              label: m.common_progress(),
              selection: title,
            }),
          },
          action: next
            ? {
                icon: "check",
                label: m.home_resume_label({ code: epCode(next), title }),
                busy: resumeMut.loading && resumeMut.variables?.id === e.id,
                onclick: () => resume(e),
              }
            : undefined,
        };
      }}
      {size}
      loading={dormantQuery.loading}
      emptyArt="tv"
      empty={m.home_nothing_to_resume()} />
  {:else}
    <PosterRail
      label={def.title()}
      items={dormant}
      keyOf={(e) => e.id}
      info={(e) => ({
        href: mediaHref(e.mediaItem),
        title: e.mediaItem.title,
        imageUrl: e.mediaItem.coverUrl,
        subtitle: m.home_resume_paused_days({ days: pausedDays(e) }),
      })}
      {size}
      metaHeight={16}
      loading={dormantQuery.loading}
      emptyArt="tv"
      empty={m.home_nothing_to_resume()}>
      {#snippet meta(e)}
        <p class="timecode text-micro mt-0.5 truncate">
          {m.home_resume_paused_days({ days: pausedDays(e) })}
        </p>
      {/snippet}
      {#snippet action(e, variant)}
        {@const next = e.progress?.nextEpisode}
        {#if next}
          <button
            type="button"
            class="btn btn-primary btn-sm {variant === 'strip'
              ? 'h-6 w-full'
              : 'shrink-0'}"
            disabled={resumeMut.loading && resumeMut.variables?.id === e.id}
            onclick={() => resume(e)}>
            ▶ {epCode(next)}
          </button>
        {/if}
      {/snippet}
    </PosterRail>
  {/if}
</WidgetShell>
