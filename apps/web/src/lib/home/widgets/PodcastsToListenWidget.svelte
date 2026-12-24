<script lang="ts">
  import type {
    HomeWidgetBody,
    PodcastEntryDto,
  } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { listPodcastsToListen } from "#lib/api/podcasts.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { workPath } from "@loomkeep/shared/rules";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.podcastsToListen;

  const query = createApiQuery(() => ({
    key: keys.podcasts.toListen(),
    fetch: listPodcastsToListen,
    enabled: !!auth.user,
  }));
  // The server's order is the freshest episode first.
  const shows = $derived(
    widget.config?.sort === "title"
      ? (query.data ?? []).toSorted((a, b) =>
          a.podcast.title.localeCompare(b.podcast.title, getLocale()),
        )
      : (query.data ?? []),
  );

  const waiting = ({ episodesToListen: count }: PodcastEntryDto) =>
    count === 1
      ? m.podcast_to_listen_one({ count })
      : m.podcast_to_listen_many({ count });
</script>

<WidgetShell icon={def.icon} title={def.title()} href="/app/podcasts">
  <PosterRail
    display={widget.config?.display}
    label={def.title()}
    items={shows}
    keyOf={(e) => e.id}
    info={(e) => ({
      href: workPath({ domain: "PODCASTS", sourceId: e.podcast.sourceId }),
      title: e.podcast.title,
      imageUrl: e.podcast.coverUrl,
      subtitle: waiting(e),
    })}
    {size}
    metaHeight={20}
    loading={query.loading}
    square
    empty={m.home_podcasts_up_to_date()}>
    {#snippet meta(e)}
      <p class="timecode text-micro mt-0.5 truncate">{waiting(e)}</p>
    {/snippet}
  </PosterRail>
</WidgetShell>
