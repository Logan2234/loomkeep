<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { listMusic } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import CoverShelf from "../CoverShelf.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { ENTRY_SORTS } from "./sorts";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.musicToListen;

  const sort = $derived(widget.config?.sort ?? "recent");
  // The albums being discovered first, as the shows in progress come before
  // the movies to watch.
  const musicQuery = createApiQuery(() => ({
    key: keys.music.toListen(sort),
    fetch: () =>
      Promise.all(
        (["LISTENING", "TO_LISTEN"] as const).map((status) =>
          listMusic({ statuses: [status], sort: ENTRY_SORTS[sort] }),
        ),
      ).then((pages) => pages.flatMap((page) => page.items)),
    enabled: !!auth.user,
  }));
</script>

<WidgetShell icon={def.icon} title={def.title()} href="/app/music">
  {#if isUiV2()}
    <CoverShelf
      display={widget.config?.display}
      label={def.title()}
      items={musicQuery.data ?? []}
      keyOf={(e) => e.id}
      itemOf={({ album }) => {
        const artist = album.artists.join(", ");
        return {
          href: workPath({ domain: "MUSIC", sourceId: album.sourceId }),
          title: album.title,
          imageUrl: album.coverUrl,
          detail: album.releaseYear
            ? `${artist}, ${album.releaseYear}`
            : artist,
          rowDetail: artist,
        };
      }}
      {size}
      loading={musicQuery.loading}
      square
      emptyArt="vinyl"
      empty={m.home_nothing_listening()}
      behind={disc} />
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={def.title()}
      items={musicQuery.data ?? []}
      keyOf={(e) => e.id}
      info={(e) => ({
        href: workPath({ domain: "MUSIC", sourceId: e.album.sourceId }),
        title: e.album.title,
        imageUrl: e.album.coverUrl,
      })}
      {size}
      loading={musicQuery.loading}
      square
      emptyArt="vinyl"
      empty={m.home_nothing_listening()} />
  {/if}
</WidgetShell>

<!-- The record slides out of the sleeve pointed at. -->
{#snippet disc()}
  <span
    aria-hidden="true"
    class="disc absolute inset-[4%] -z-1 rounded-full transition-transform duration-300 ease-out group-hover:translate-x-[34%] group-focus-visible:translate-x-[34%] motion-reduce:transition-none">
  </span>
{/snippet}

<style>
  .disc {
    background:
      radial-gradient(
        circle,
        var(--bg) 0 3%,
        var(--stat-music) 3.5% 16%,
        transparent 16.5%
      ),
      repeating-radial-gradient(circle, #17181d 0 2px, #0c0d10 2px 4px);
    box-shadow: inset 0 0 0 1px #2b2d35;
  }
</style>
