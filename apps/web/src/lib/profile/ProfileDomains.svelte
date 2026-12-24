<script lang="ts">
  import type { ProfileDomainStatDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getProfileFigures } from "#lib/api/stats.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { figureLines } from "#lib/home/figure-lines.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";

  // The V2's library: one row per domain, what it holds and what was made of
  // it. The period only changes the latter.
  let {
    username,
    domains,
    selfManage,
    preview,
  }: {
    username: string;
    domains: ProfileDomainStatDto[];
    selfManage: boolean;
    preview?: ProfilePreviewAudience;
  } = $props();

  const year = new Date().getFullYear();
  let period = $state<"year" | "all">("year");

  const figuresQuery = createApiQuery(() => ({
    key: keys.profile.figures(username, year, preview),
    fetch: () => getProfileFigures(username, year, preview),
  }));
  const figures = $derived(
    figuresQuery.data
      ? figureLines(
          period === "year"
            ? figuresQuery.data.thisYear
            : figuresQuery.data.allTime,
        )
      : [],
  );

  // The viewer's own domains, in their own order, whoever's profile this is.
  // A "coming soon" one they opted into has no count: nothing is behind it.
  const rows = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter(isDomainEnabled)
      .map((domain) => ({
        domain,
        stat: domains.find((stat) => stat.domain === domain) ?? null,
        figure: figures.find((line) => line.domain === domain) ?? null,
      })),
  );
  const shown = $derived(
    rows.filter(({ stat }) => stat?.visible && stat.count > 0),
  );
  const sum = (field: "count" | "favorites") =>
    shown.reduce((total, { stat }) => total + (stat?.[field] ?? 0), 0);

  const titles = (count: number) =>
    count > 1 ? m.library_title_many() : m.library_title_one();
  const favorites = (count: number) =>
    `${formatNumber(count)} ${count > 1 ? m.profile_favorite_many() : m.profile_favorite_one()}`;

  const total = $derived(
    [
      `${formatNumber(sum("count"))} ${titles(sum("count"))}`,
      ...(sum("favorites") > 0 ? [favorites(sum("favorites"))] : []),
    ].join(", "),
  );
</script>

{#snippet summary()}
  {#if shown.length > 0}<span class="text-dim text-sm">{total}</span>{/if}
{/snippet}

<SideBlock title={m.common_library()} action={summary}>
  {#if shown.length > 0}
    <div class="mt-1 flex h-4.5 gap-0.5" aria-hidden="true">
      {#each shown as { domain, stat } (domain)}
        <span
          class="min-w-1 rounded"
          style:background={DOMAINS[domain].accent}
          style:flex-grow={stat?.count}></span>
      {/each}
    </div>
  {/if}

  <div class="mt-4.5">
    {#if figuresQuery.loading || figures.length > 0}
      <div class="period mb-1">
        <SegmentedControl
          label={m.profile_figures_period()}
          options={[
            { value: "year", label: String(year) },
            { value: "all", label: m.profile_figures_all_time() },
          ]}
          value={period}
          onChange={(value) => (period = value)} />
      </div>
    {/if}
    <ul>
      {#each rows as { domain, stat, figure } (domain)}
        {@const { accent, icon, label, href, comingSoon } = DOMAINS[domain]}
        {@const link = selfManage && stat && !comingSoon ? href : undefined}
        <li>
          <svelte:element
            this={link ? "a" : "div"}
            href={link}
            class="row -mx-3 grid items-center gap-x-4 rounded-xl px-3 py-2.5 {link
              ? 'hover:bg-hover transition-colors duration-150'
              : ''}">
            <span
              class="grid h-11 w-11 place-items-center rounded-xl max-md:row-span-2 max-md:self-start"
              style:background={`color-mix(in srgb, ${accent} 20%, transparent)`}
              style:color={accent}>
              <Icon name={icon} class="h-5.5 w-5.5" />
            </span>
            <b class="min-w-0 truncate text-[1.0625rem]">{label}</b>
            {#if !stat}
              <span class="text-dim text-sm max-md:text-right">
                {m.common_coming_soon()}
              </span>
            {:else if !stat.visible}
              <span
                class="text-dim flex items-center gap-2 max-md:justify-end max-md:text-sm">
                <Icon name="lock" class="h-4 w-4" />
                {m.common_private()}
              </span>
            {:else}
              <span
                class="flex items-baseline gap-3 whitespace-nowrap max-md:justify-end">
                <span class="text-soft max-md:order-1">
                  <b class="font-display text-fg text-2xl font-extrabold">
                    {formatNumber(stat.count)}
                  </b>
                  {titles(stat.count)}
                </span>
                {#if stat.favorites > 0}
                  <span class="text-accent text-sm font-semibold">
                    <span aria-hidden="true">
                      ♥ {formatNumber(stat.favorites)}
                    </span>
                    <span class="sr-only">{favorites(stat.favorites)}</span>
                  </span>
                {/if}
              </span>
              <span
                class="text-soft min-w-0 max-md:col-span-2 max-md:col-start-2 max-md:min-h-5 max-md:text-sm">
                {#if figure}
                  <b class="text-fg">
                    {formatNumber(figure.value)}
                    {figure.label}
                  </b>
                  {#if figure.detail}
                    <span aria-hidden="true">·</span>
                    {figure.detail}
                  {/if}
                {/if}
              </span>
            {/if}
          </svelte:element>
        </li>
      {/each}
    </ul>
  </div>
</SideBlock>

<style>
  .row {
    grid-template-columns: 2.75rem minmax(0, 1fr) auto;
  }

  @media (width >= 48rem) {
    .row {
      grid-template-columns: 2.75rem 9.5rem 13rem minmax(0, 1fr);
    }

    /* Above the column it changes. */
    .period {
      margin-left: calc(2.75rem + 9.5rem + 13rem + 3rem);
    }
  }
</style>
