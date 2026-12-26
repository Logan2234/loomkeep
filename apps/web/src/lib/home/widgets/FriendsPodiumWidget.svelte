<script lang="ts">
  import { LEADERBOARD_PERIOD_LABELS } from "#lib/constants/leaderboard-labels.js";
  import type {
    HomeWidgetBody,
    LeaderboardEntryDto,
  } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { getLeaderboard } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { profilePath } from "@loomkeep/shared/rules";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.friendsPodium;

  const scope = $derived(widget.config?.scope ?? "friends");
  const period = $derived(widget.config?.period ?? "month");
  // Same cache entry as the leaderboard's matching tab.
  const boardQuery = createApiQuery(() => ({
    key: keys.gamification.leaderboard(scope, period),
    fetch: () => getLeaderboard(scope, period),
  }));
  const top = $derived((boardQuery.data?.entries ?? []).slice(0, 3));
  // The viewer's own line, when they're ranked but not on the podium.
  const viewer = $derived.by((): LeaderboardEntryDto | null => {
    const board = boardQuery.data;
    if (!board) return null;
    if (board.viewerOutsideTop) return board.viewerOutsideTop;
    const self = board.entries.find((e) => e.isViewer);
    return self && self.rank > 3 ? self : null;
  });

  const body = $derived(bodyOf(size));
  const wide = $derived(body.width >= 460 && top.length > 0);
  const ranking = $derived(
    (boardQuery.data?.entries ?? []).slice(
      0,
      Math.max(3, Math.floor((body.height - 40) / 49)),
    ),
  );
  /** What the viewer is short of to pass the one just above. */
  const gap = $derived.by(() => {
    const entries = boardQuery.data?.entries ?? [];
    const index = entries.findIndex((entry) => entry.isViewer);
    if (index < 1) return null;
    const above = entries[index - 1];
    return {
      xp: formatNumber(above.xp - entries[index].xp + 1),
      name: firstName(above),
    };
  });
  const firstName = (entry: LeaderboardEntryDto) =>
    entry.displayName.split(" ")[0];
  const nameOf = (entry: LeaderboardEntryDto) =>
    entry.isViewer ? m.common_you() : entry.displayName;
  // Of the height of the widget: the winner's step, then the two others.
  const STEP_SHARE = [0.38, 0.25, 0.17];
  const stepHeight = (place: number) =>
    Math.round(Math.min(body.height, 260) * STEP_SHARE[place]);

  // Second, first, third: the winner stands in the middle, highest.
  const STEPS: { place: number; height: string }[] = [
    { place: 1, height: "h-10" },
    { place: 0, height: "h-14" },
    { place: 2, height: "h-7" },
  ];
</script>

<WidgetShell
  icon={def.icon}
  title={scope === "friends"
    ? def.title()
    : m.gamification_widget_podium_global_title()}
  tag={isUiV2() && size.width < 340
    ? undefined
    : LEADERBOARD_PERIOD_LABELS[period]()}
  href="/app/leaderboard"
  linkLabel={m.common_see()}>
  {#if boardQuery.loading}
    <div class="flex h-full items-end justify-center gap-3">
      {#each STEPS as step (step.place)}
        <div class="skeleton w-14 rounded-t-md {step.height}"></div>
      {/each}
    </div>
  {:else if top.length > 0 && isUiV2()}
    <div class="flex h-full gap-5">
      <!-- Down to the edge of the ground, like steps on the floor. -->
      <ol
        class="-mb-4.25 flex min-w-0 items-end gap-2.5 {wide
          ? 'w-66 shrink-0'
          : 'flex-1'}">
        {#each STEPS as step (step.place)}
          {@const entry = top[step.place]}
          <li class="flex min-w-0 flex-1 flex-col items-center">
            {#if entry}
              <a
                href={profilePath(entry.username)}
                class="group flex w-full flex-col items-center">
                <span class={step.place === 0 ? "winner grid" : "grid"}>
                  <Avatar
                    seed={entry.username}
                    url={entry.avatarUrl}
                    size={step.place === 0 ? 46 : 38} />
                </span>
                <b
                  class="group-hover:text-accent mt-1.5 w-full truncate text-center text-sm transition-colors duration-150">
                  {nameOf(entry)}
                </b>
              </a>
              <span class="text-soft text-[0.8125rem]">
                {m.gamification_podium_xp({ xp: formatNumber(entry.xp) })}
              </span>
              <span
                class="step font-display mt-1.5 grid w-full justify-items-center rounded-t-[10px] pt-1 text-xl font-extrabold"
                data-place={step.place + 1}
                style:height={`${stepHeight(step.place)}px`}>
                {entry.rank}
              </span>
            {/if}
          </li>
        {/each}
      </ol>
      {#if wide}
        <div class="min-w-0 flex-1 self-center">
          <ol class="flex flex-col gap-0.5">
            {#each ranking as entry (entry.username)}
              <li>
                <a
                  href={profilePath(entry.username)}
                  class="hover:bg-hover flex items-center gap-3 rounded-xl px-3 py-1.5 transition-colors duration-150 {entry.isViewer
                    ? 'bg-btn/15'
                    : ''}">
                  <b class="text-soft w-4 shrink-0">{entry.rank}</b>
                  <Avatar
                    seed={entry.username}
                    url={entry.avatarUrl}
                    size={32} />
                  <b class="min-w-0 flex-1 truncate text-[0.9375rem]">
                    {entry.isViewer ? m.common_you() : firstName(entry)}
                  </b>
                  <span class="text-soft shrink-0 text-[0.90625rem]">
                    {m.gamification_podium_xp({ xp: formatNumber(entry.xp) })}
                  </span>
                </a>
              </li>
            {/each}
          </ol>
          {#if gap || viewer}
            <p class="text-soft mx-3 mt-2.5 text-[0.90625rem] leading-snug">
              {gap
                ? m.home_podium_gap(gap)
                : m.gamification_podium_viewer({
                    rank: viewer!.rank,
                    xp: formatNumber(viewer!.xp),
                  })}
            </p>
          {/if}
        </div>
      {/if}
    </div>
  {:else if top.length > 0}
    <div class="flex h-full flex-col">
      <ol class="flex min-h-0 flex-1 items-end justify-center gap-2">
        {#each STEPS as step (step.place)}
          {@const entry = top[step.place]}
          <li class="flex w-1/3 max-w-24 min-w-0 flex-col items-center">
            {#if entry}
              <Avatar
                seed={entry.username}
                url={entry.avatarUrl}
                size={step.place === 0 ? 44 : 36} />
              <p
                class="mt-1 w-full truncate text-center text-xs font-semibold {entry.isViewer
                  ? 'text-accent'
                  : ''}">
                {entry.displayName}
              </p>
              <p class="timecode text-micro">
                {m.gamification_podium_xp({ xp: formatNumber(entry.xp) })}
              </p>
              <div
                class="border-accent/40 mt-1 flex w-full items-start justify-center rounded-t-md border border-b-0 pt-1 {step.place ===
                0
                  ? 'bg-accent/20'
                  : 'bg-surface-2'} {step.height}">
                <span class="timecode text-accent text-xs font-bold">
                  {entry.rank}
                </span>
              </div>
            {/if}
          </li>
        {/each}
      </ol>
      {#if viewer}
        <p
          class="border-border text-dim mt-2 shrink-0 border-t pt-2 text-center text-xs">
          {m.gamification_podium_viewer({
            rank: viewer.rank,
            xp: formatNumber(viewer.xp),
          })}
        </p>
      {/if}
    </div>
  {:else}
    <div class="v2:items-start flex h-full items-center">
      <EmptyState compact art="trophy">
        {m.gamification_podium_empty()}
      </EmptyState>
    </div>
  {/if}
</WidgetShell>

<style>
  .winner {
    border-radius: 24%;
    box-shadow:
      0 0 0 3px var(--surface),
      0 0 0 5px #f5b942;
  }

  .step {
    background: linear-gradient(180deg, #ffd774, #d99a1c);
    color: #22170a;
  }

  .step[data-place="2"] {
    background: linear-gradient(180deg, #e6ebf2, #9aa4b2);
  }

  .step[data-place="3"] {
    background: linear-gradient(180deg, #e3a86c, #9a5b26);
  }
</style>
