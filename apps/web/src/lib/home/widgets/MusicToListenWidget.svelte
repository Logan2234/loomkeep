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
</WidgetShell>
