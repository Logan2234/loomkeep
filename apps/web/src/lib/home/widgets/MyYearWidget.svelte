<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getMyYear } from "#lib/api/stats.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { figureLines } from "#lib/home/figure-lines.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.myYear;
  // The viewer's own calendar year, not the server's.
  const year = new Date().getFullYear();

  const yearQuery = createApiQuery(() => ({
    key: keys.home.myYear(year),
    fetch: () => getMyYear(year),
    enabled: !!auth.user,
  }));

  const lines = $derived(yearQuery.data ? figureLines(yearQuery.data) : []);

  const body = $derived(bodyOf(size));
  const wide = $derived(body.width >= Math.max(2, lines.length) * 120);
  const roomy = $derived(
    body.height / (wide ? 1 : Math.ceil(lines.length / 2)) >= 88,
  );
</script>

<WidgetShell icon={def.icon} title={def.title()} tag={String(year)}>
  {#if yearQuery.loading}
    <p class="text-dim text-sm">{m.common_loading()}</p>
  {:else if lines.length === 0}
    <p class="text-dim text-sm">{m.home_my_year_empty()}</p>
  {:else if isUiV2()}
    <!-- A tile per domain, large when the widget is wide enough for one line. -->
    <ul
      class="grid h-full auto-rows-fr {wide ? 'gap-2.5' : 'gap-2'}"
      style:grid-template-columns={`repeat(${wide ? lines.length : Math.min(2, lines.length)}, minmax(0, 1fr))`}>
      {#each lines as line (line.domain)}
        <li
          class="bg-surface-2 relative flex min-w-0 flex-col justify-center rounded-[13px] {wide
            ? 'px-4 py-3'
            : 'px-3 py-1.5'}">
          <span
            class="absolute top-2.5 right-2.5"
            style:color={DOMAINS[line.domain].accent}>
            <Icon name={DOMAINS[line.domain].icon} class="h-4.5 w-4.5" />
          </span>
          <b
            class="font-display leading-none font-extrabold {wide
              ? 'text-[2.6rem]'
              : 'text-2xl'}">
            {formatNumber(line.value)}
          </b>
          <span class="truncate {wide ? 'mt-1.5' : 'mt-0.5 text-sm'}">
            {line.short}
          </span>
          {#if line.detail && roomy}
            <span class="text-soft line-clamp-2 text-[0.84375rem] leading-snug">
              {line.detail}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <ul class="flex flex-col">
      {#each lines as line (line.domain)}
        <li
          class="border-surface-2 v2:border-t-0 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2.5 border-t py-2 first:border-t-0 first:pt-0">
          <Icon
            name={DOMAINS[line.domain].icon}
            class="text-dim h-4 w-4 self-center" />
          <div class="min-w-0">
            <p class="truncate text-sm">
              <span class="font-display text-xl font-extrabold tabular-nums">
                {formatNumber(line.value)}
              </span>
              {line.label}
            </p>
            {#if line.detail}
              <p class="text-dim truncate text-xs">{line.detail}</p>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</WidgetShell>
