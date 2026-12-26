<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type {
    GameEntryDto,
    HomeWidgetBody,
  } from "#lib/api/generated/contracts.js";
  import { listGames } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    type HomeWidgetSort,
    type GameSortKey,
  } from "@loomkeep/shared/contracts";
  import CoverShelf from "../CoverShelf.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { formatHours } from "#lib/ui/format.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import PosterRail from "../PosterRail.svelte";
  import type { Snippet } from "svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { ENTRY_SORTS } from "./sorts";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.gamesPlaying;
  // A game's progress is how long it's been played.
  const SORTS: Partial<Record<HomeWidgetSort, GameSortKey>> = {
    ...ENTRY_SORTS,
    progress: "playtime",
  };

  const sort = $derived(widget.config?.sort ?? "recent");
  const gamesQuery = createApiQuery(() => ({
    key: keys.games.playing(sort),
    fetch: () =>
      listGames({
        statuses: ["PLAYING"],
        sort: SORTS[sort],
      }).then((r) => r.items),
    enabled: !!auth.user,
  }));

  const games = $derived(gamesQuery.data ?? []);
  const hrefOf = (e: GameEntryDto) =>
    workPath({ domain: "GAMES", sourceId: e.game.sourceId });
  /** The time played against how long the game usually takes. */
  const progressOf = (e: GameEntryDto) =>
    e.usualPlaytimeMinutes
      ? {
          value: Math.min(
            100,
            (e.playtimeMinutes / e.usualPlaytimeMinutes) * 100,
          ),
          label: m.common_selection_summary({
            label: m.common_progress(),
            selection: e.game.title,
          }),
        }
      : undefined;

  const hours = (minutes: number) =>
    `${Math.round(minutes / 60)} ${m.home_played_hours_suffix()}`;
</script>

<!-- The first of the shelf, in the widget's own order, with its figures beside
     it: once there is room for others after it. -->
{#snippet lead(e: GameEntryDto, height: number, usual: Snippet)}
  {#if e === games[0] && size.width >= 480 && e.playtimeMinutes > 0}
    {@const cover = Math.min(height - 4, 210)}
    <a
      href={hrefOf(e)}
      class="group isolate mr-1.5 flex w-66 items-center gap-4">
      <span class="shrink-0" style:width={`${Math.round((cover * 2) / 3)}px`}>
        <CoverFrame src={e.game.coverUrl} glow={false} class="rounded-[13px]">
          <Poster src={e.game.coverUrl} title={e.game.title} alt="" seasonal />
        </CoverFrame>
      </span>
      <span class="min-w-0 flex-1">
        <span
          class="font-display group-hover:text-accent line-clamp-2 text-lg leading-6 font-bold transition-colors duration-150">
          {e.game.title}
        </span>
        <span
          class="font-display mt-1.5 block text-[2.1rem] leading-9 font-extrabold tracking-tight">
          {formatHours(e.playtimeMinutes)}
        </span>
        {#if e.usualPlaytimeMinutes}
          <span class="text-soft mt-0.5 mb-2 block text-sm">
            {m.home_usual_length({ time: formatHours(e.usualPlaytimeMinutes) })}
          </span>
          <ProgressBar {...progressOf(e)!} height="h-1.5" />
        {/if}
      </span>
    </a>
  {:else}
    {@render usual()}
  {/if}
{/snippet}

<WidgetShell icon={def.icon} title={def.title()} href="/app/games">
  {#if isUiV2()}
    <CoverShelf
      display={widget.config?.display}
      label={def.title()}
      items={games}
      keyOf={(e) => e.id}
      itemOf={(e) => {
        const played =
          e.playtimeMinutes > 0 ? formatHours(e.playtimeMinutes) : undefined;
        return {
          href: hrefOf(e),
          title: e.game.title,
          imageUrl: e.game.coverUrl,
          detail: played,
          rowDetail:
            played && e.usualPlaytimeMinutes
              ? m.home_played_of({
                  played,
                  usual: formatHours(e.usualPlaytimeMinutes),
                })
              : played,
          progress: progressOf(e),
        };
      }}
      {size}
      loading={gamesQuery.loading}
      emptyArt="controller"
      empty={m.home_nothing_playing()}
      customCard={lead} />
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={def.title()}
      items={gamesQuery.data ?? []}
      keyOf={(e) => e.id}
      info={(e) => ({
        href: workPath({ domain: "GAMES", sourceId: e.game.sourceId }),
        title: e.game.title,
        imageUrl: e.game.coverUrl,
        subtitle: e.playtimeMinutes > 0 ? hours(e.playtimeMinutes) : undefined,
      })}
      {size}
      metaHeight={16}
      loading={gamesQuery.loading}
      emptyArt="controller"
      empty={m.home_nothing_playing()}>
      {#snippet meta(e)}
        {#if e.playtimeMinutes > 0}
          <p class="timecode text-micro">{hours(e.playtimeMinutes)}</p>
        {/if}
      {/snippet}
    </PosterRail>
  {/if}
</WidgetShell>
