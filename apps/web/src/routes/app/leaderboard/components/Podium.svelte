<script lang="ts">
  import type { LeaderboardEntryDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { profilePath } from "@loomkeep/shared/rules";

  // The first three, on steps in their metal's light.
  let { entries }: { entries: LeaderboardEntryDto[] } = $props();

  const STEPS = [
    { metal: "gold", order: "order-2", height: "h-33", avatar: 88 },
    { metal: "silver", order: "order-1", height: "h-23", avatar: 72 },
    { metal: "bronze", order: "order-3", height: "h-16", avatar: 64 },
  ];
</script>

<ol class="flex items-end justify-center gap-2 md:gap-3.5">
  {#each entries as entry, i (entry.id)}
    {@const step = STEPS[i]}
    <li class="max-w-50 min-w-0 flex-1 {step.order}">
      <a
        href={profilePath(entry.username)}
        class="group flex flex-col items-center text-center {step.metal}">
        <span
          class="avatar flex rounded-2xl transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none">
          <Avatar
            seed={entry.username}
            url={entry.avatarUrl}
            size={layout.compact ? step.avatar - 12 : step.avatar}
            class="rounded-2xl" />
        </span>
        <b
          class="mt-3.5 w-full truncate font-semibold {entry.isViewer
            ? 'text-accent'
            : ''}">
          {entry.displayName}
        </b>
        <span class="text-dim text-sm">
          {m.gamification_podium_xp({ xp: formatNumber(entry.xp) })}
        </span>
        <span
          class="step font-display mt-3 block w-full rounded-t-2xl pt-2.5 text-3xl leading-none font-extrabold {step.height}">
          {entry.rank}
        </span>
      </a>
    </li>
  {/each}
</ol>

<style>
  .gold {
    --metal: var(--tier-gold);
  }

  .silver {
    --metal: var(--tier-silver);
  }

  .bronze {
    --metal: var(--tier-bronze);
  }

  .avatar {
    box-shadow:
      0 0 0 3px var(--bg),
      0 0 0 6px var(--metal);
  }

  .step {
    color: var(--metal);
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, var(--metal) 26%, var(--bg)),
      var(--bg)
    );
  }
</style>
