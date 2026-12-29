<script lang="ts">
  import type { OnThisDayEntryDto } from "#lib/api/generated/contracts.js";
  import { localDateInput } from "#lib/ui/date.js";
  import { getOnThisDay } from "#lib/api/stats.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { formatDate } from "#lib/ui/format.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import CoverShelf from "../CoverShelf.svelte";
  import type { Snippet } from "svelte";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.onThisDay;

  const YEARS_BACK = 5;

  // The viewer's own calendar day, not the server's.
  const today = new Date();
  const localDay = localDateInput(today);

  const memoriesQuery = createApiQuery(() => ({
    key: keys.home.onThisDay(localDay),
    fetch: () => getOnThisDay(localDay, YEARS_BACK),
    enabled: !!auth.user,
  }));

  const memories = $derived(memoriesQuery.data ?? []);
  const yearOf = (entry: OnThisDayEntryDto) =>
    new Date(entry.date).getFullYear();
  /** The year stands before the first of its works only. */
  const opensYear = (entry: OnThisDayEntryDto) =>
    memories.find((other) => yearOf(other) === yearOf(entry)) === entry;
  const deed = (entry: OnThisDayEntryDto) =>
    entry.count > 1
      ? m.home_episodes_many({ count: entry.count })
      : {
          watched: m.home_day_watched,
          listened: m.home_day_listened,
          started: m.home_day_started,
          finished: m.home_day_finished,
        }[entry.kind]();
</script>

{#snippet year(e: OnThisDayEntryDto)}
  <b
    class="font-display text-accent w-11.5 shrink-0 text-lg leading-6 font-extrabold">
    {opensYear(e) ? yearOf(e) : ""}
  </b>
{/snippet}

{#snippet dated(e: OnThisDayEntryDto, _height: number, usual: Snippet)}
  <div class="flex h-6 items-center gap-2 pb-2">
    {#if opensYear(e)}
      <b class="font-display text-accent text-lg leading-6 font-extrabold">
        {yearOf(e)}
      </b>
    {/if}
    <span class="bg-border h-px flex-1"></span>
  </div>
  {@render usual()}
{/snippet}

<WidgetShell
  icon={def.icon}
  title={m.home_on_a_day({
    day: formatDate(today, { day: "numeric", month: "long" }),
  })}
  tag={undefined}>
  <CoverShelf
    label={def.title()}
    items={memories}
    keyOf={(e) => `${e.domain}:${e.title}:${e.date}`}
    itemOf={(e) => ({
      href: e.href,
      title: e.title,
      imageUrl: e.imageUrl,
      detail: deed(e),
      square: hasSquareCovers(e.domain),
    })}
    {size}
    headroom={32}
    loading={memoriesQuery.loading}
    emptyArt="calendar"
    empty={m.home_day_empty()}
    lead={year}
    customCard={dated} />
</WidgetShell>
