<script lang="ts">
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
  const musicQuery = createApiQuery(() => ({
    key: keys.music.toListen(sort),
    fetch: () =>
      listMusic({ statuses: ["TO_LISTEN"], sort: ENTRY_SORTS[sort] }).then(
        (r) => r.items,
      ),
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
      href: `/app/music/${e.album.sourceId}`,
      title: e.album.title,
      imageUrl: e.album.coverUrl,
    })}
    {size}
    loading={musicQuery.loading}
    emptyArt="vinyl"
    empty={m.home_nothing_listening()} />
</WidgetShell>
