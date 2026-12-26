<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import ActivityItem from "#lib/social/ActivityItem.svelte";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import FeedRow from "#lib/social/FeedRow.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { loadActivity } from "./activity";
  import { widgetDomains } from "./domains";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.activity;

  const domains = $derived(widgetDomains(widget));
  const previewQuery = createApiQuery(() => ({
    key: keys.feed.home(domains?.join(",") ?? "ALL"),
    fetch: () => loadActivity(domains),
  }));
  const events = $derived(previewQuery.data ?? []);

  // Events wrap onto a second line unpredictably, so the list scrolls rather
  // than counting how many fit.
  const columns = $derived(bodyOf(size).width >= 720 ? 2 : 1);
</script>

<WidgetShell
  icon={def.icon}
  title={def.title()}
  href="/app/feed"
  linkLabel={m.home_activity_view_feed()}>
  {#if previewQuery.loading}
    <div class="space-y-2">
      {#each { length: 3 } as _, i (i)}
        <div class="skeleton h-14 w-full rounded-xl"></div>
      {/each}
    </div>
  {:else if events.length > 0 && isUiV2()}
    <!-- Two columns are parted by a rule, and by enough room to read apart. -->
    <ul
      class="no-scrollbar relative -mx-3 grid h-full auto-rows-max content-start gap-y-1 overflow-y-auto px-3 {columns ===
      2
        ? 'gap-x-16'
        : ''}"
      style:grid-template-columns={`repeat(${columns}, minmax(0, 1fr))`}>
      {#if columns === 2}
        <li
          class="bg-border pointer-events-none absolute inset-y-0 left-1/2 w-px"
          aria-hidden="true">
        </li>
      {/if}
      {#each events as event (event.id)}
        <FeedRow {event} compact />
      {/each}
    </ul>
  {:else if events.length > 0}
    <!-- Rows as tall as their event: each event is a card, which hides its
         overflow and so may shrink to nothing — auto rows would squeeze
         them all into the widget's height rather than let the list scroll. -->
    <ul
      class="no-scrollbar grid h-full auto-rows-max content-start gap-2 overflow-y-auto"
      style:grid-template-columns={`repeat(${columns}, minmax(0, 1fr))`}>
      {#each events as event (event.id)}
        <ActivityItem {event} />
      {/each}
    </ul>
  {:else}
    <div class="v2:items-start flex h-full items-center">
      <EmptyState compact art="people">{m.home_activity_empty()}</EmptyState>
    </div>
  {/if}
</WidgetShell>
