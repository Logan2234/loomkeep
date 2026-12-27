<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";

  import { listLibrary } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { dailyIdeas, localDayNumber } from "#lib/home/daily-pick.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import TonightCard from "./TonightCard.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.tonightPick;

  const plannedQuery = createApiQuery(() => ({
    key: keys.home.tonightPick(),
    fetch: () =>
      listLibrary({ statuses: ["PLANNED"] }).then((r) =>
        // Nothing still to come can be watched tonight.
        r.items.filter((e) => !e.mediaItem.upcoming),
      ),
    enabled: !!auth.user,
  }));

  // Sorted by id so the pick doesn't depend on the order the API sends.
  // Nothing picked means every type.
  const types = $derived(widget.config?.mediaTypes ?? []);
  const candidates = $derived(
    (plannedQuery.data ?? [])
      .filter((e) => types.length === 0 || types.includes(e.mediaItem.type))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
  const ideas = $derived(
    dailyIdeas(
      candidates.length,
      auth.user?.id ?? "",
      localDayNumber(new Date()),
    ),
  );
  let further = $state(0);
  const pick = $derived(candidates[ideas[further % ideas.length]] ?? null);

  // Poster beside the text when there's room, above it otherwise; either
  // way as tall as the widget allows.
  const body = $derived(bodyOf(size));
  const side = $derived(body.width >= 300);
  const posterHeight = $derived(
    side ? body.height : Math.max(80, body.height - 64),
  );
</script>

{#if pick}
  <TonightCard
    entry={pick}
    title={def.title()}
    {size}
    onanother={candidates.length > 1 ? () => further++ : undefined} />
{:else}
  <WidgetShell icon={def.icon} title={def.title()}>
    {#if plannedQuery.loading}
      <div class="flex h-full gap-3">
        <div
          class="skeleton shrink-0 rounded-lg"
          style:height={`${posterHeight}px`}
          style:width={`${(posterHeight * 2) / 3}px`}>
        </div>
      </div>
    {:else}
      <p
        class="text-dim flex h-full items-start justify-start text-left text-sm">
        {m.home_tonight_pick_empty()}
      </p>
    {/if}
  </WidgetShell>
{/if}
