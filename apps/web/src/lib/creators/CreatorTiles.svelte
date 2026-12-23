<script lang="ts">
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { addWorkToLibrary } from "#lib/chat/work-library.js";
  import { versionKindLabel } from "#lib/games/game-kinds.js";
  import { m } from "#lib/paraglide/messages.js";
  import { joinMeta } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import TileGrid from "#lib/work/TileGrid.svelte";
  import WorkTile from "#lib/work/WorkTile.svelte";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import { workHref } from "./creator-href";

  // The works on a V2 creator's page, each with the viewer's status or a
  // button to add it.
  let {
    works,
    shownKey,
    note,
    volumes = false,
    loading = 0,
  }: {
    works: CreatorWorkDto[];
    /** The query they come from, refetched once one is added. */
    shownKey: readonly unknown[];
    /** A line of its own under a work: the part played. */
    note?: (work: CreatorWorkDto) => string;
    /** A series: each book gives its number. */
    volumes?: boolean;
    loading?: number;
  } = $props();

  const reduced = prefersReducedMotion();
  const addMut = createApiMutation(() => ({
    mutate: (href: string) => addWorkToLibrary({ href }),
    invalidates: invalidate.libraryEntry(shownKey),
    errorToast: true,
  }));

  const meta = (work: CreatorWorkDto) =>
    joinMeta(
      volumes && work.series
        ? m.creator_series_volume({ position: work.series.position })
        : null,
      work.upcoming && !work.status ? m.media_upcoming() : null,
      work.year,
      work.versionKind ? versionKindLabel(work.versionKind) : null,
    );
</script>

<TileGrid {loading}>
  {#each works as work (`${work.type}:${work.sourceId}`)}
    {@const href = workHref(work)}
    <div
      class="min-w-0"
      animate:flip={{ duration: reduced ? 0 : 250 }}
      in:fade|global={{ duration: reduced ? 0 : 150 }}
      out:fade={{ duration: reduced ? 0 : 100 }}>
      <WorkTile
        {href}
        title={work.title}
        coverUrl={work.coverUrl}
        square={work.domain === "MUSIC"}
        adult={work.isAdult}
        status={work.status
          ? {
              domain: work.domain,
              status: work.status,
              movie: work.type === "MOVIE",
            }
          : null}
        meta={meta(work)}
        note={note?.(work)}
        adding={addMut.loading}
        onAdd={() => addMut.mutate(href)} />
    </div>
  {/each}
</TileGrid>
