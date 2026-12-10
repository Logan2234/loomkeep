<script lang="ts">
  import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
  import TrackingStatusBadge from "#lib/library/TrackingStatusBadge.svelte";
  import { workHref } from "#lib/creators/creator-href.js";
  import { versionKindLabel } from "#lib/games/game-kinds.js";
  import PosterCard from "#lib/work/PosterCard.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { EntryStatus, GameStatus } from "@loomkeep/shared/enums";

  let { work }: { work: CreatorWorkDto } = $props();
</script>

<PosterCard href={workHref(work)} src={work.coverUrl} title={work.title}>
  {#snippet badge()}
    {#if work.status && work.domain === "GAMES"}
      <TrackingStatusBadge
        domain="GAMES"
        status={work.status as GameStatus}
        onImage
        compact />
    {:else if work.status}
      <TrackingStatusBadge
        domain="MEDIA"
        status={work.status as EntryStatus}
        onImage
        compact />
    {:else if work.upcoming}
      <span
        class="rounded-full bg-black/70 px-1.5 py-0.5 text-[0.6rem] font-bold text-white">
        {m.media_saga_upcoming()}
      </span>
    {/if}
  {/snippet}
  {#snippet meta()}
    <span class="text-dim text-micro">{work.year ?? "—"}</span>
    {#if work.versionKind}
      <span class="text-dim text-micro">&nbsp;·&nbsp;</span><span
        class="text-accent text-micro font-semibold">
        {versionKindLabel(work.versionKind)}
      </span>
    {/if}
  {/snippet}
</PosterCard>
