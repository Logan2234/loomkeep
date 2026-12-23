<script lang="ts">
  // A production company's, a network's or a game company's page: who it
  // is, then its films and series (or the games it developed and published)
  // 20 at a time, each with the viewer's status. No "in my library" filter:
  // the catalogue comes from the source a page at a time, and the library
  // stores no studio to filter on.
  import {
    getStudioPage,
    getStudioWorks,
    type StudioTab,
  } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CreatorPageSkeleton from "#lib/creators/CreatorPageSkeleton.svelte";
  import CreatorWorksGrid from "#lib/creators/CreatorWorksGrid.svelte";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import DetailsCard from "#lib/work/DetailsCard.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import CreatorNames from "./CreatorNames.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { creatorPeek } from "#lib/creators/peek/peek.svelte.js";
  import { studioHref } from "#lib/creators/creator-href.js";
  import { formatRegion, joinMeta } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type {
    CreatorSource,
    StudioKind,
    StudioWorkOrder,
  } from "@loomkeep/shared/contracts";

  let {
    kind,
    source,
    id,
  }: { kind: StudioKind; source: CreatorSource; id: string } = $props();

  const studioQuery = createApiQuery(() => ({
    key: keys.creators.studio(kind, source, id),
    fetch: () => getStudioPage(kind, source, id),
    enabled: !!source && !!id,
  }));
  const studio = $derived(studioQuery.data);

  const isGames = $derived(source === "igdb");
  let chosenType = $state<StudioTab | null>(null);
  let order = $state<StudioWorkOrder>("known");

  const types = $derived(
    !studio
      ? []
      : (
          (isGames
            ? [
                ["DEVELOPED", studio.developedCount],
                ["PUBLISHED", studio.publishedCount],
              ]
            : [
                ["MOVIE", studio.movieCount],
                ["SERIES", studio.seriesCount],
              ]) as [StudioTab, number][]
        ).filter(([, count]) => count > 0),
  );
  const type = $derived<StudioTab>(
    chosenType ?? types[0]?.[0] ?? (isGames ? "DEVELOPED" : "SERIES"),
  );

  const worksKey = $derived(
    keys.creators.studioWorks(kind, source, id, type, order),
  );
  const worksQuery = createPagedQuery(() => ({
    key: worksKey,
    fetch: (page) =>
      getStudioWorks(kind, source, id, { tab: type, order, page }),
    enabled: !!studio && types.length > 0,
    keepPreviousData: true,
  }));

  const TAB_LABEL: Record<StudioTab, () => string> = {
    MOVIE: () => m.media_movies(),
    SERIES: () => m.media_series_plural(),
    DEVELOPED: () => m.creator_games_developed(),
    PUBLISHED: () => m.creator_games_published(),
  };
  const countLabel = (t: StudioTab, count: number) =>
    ({
      MOVIE: () => m.creator_count_movies({ count }),
      SERIES: () => m.creator_count_series({ count }),
      DEVELOPED: () => m.creator_count_developed({ count }),
      PUBLISHED: () => m.creator_count_published({ count }),
    })[t]();
  const kindLabel = $derived(
    isGames
      ? m.creator_studio_game_company()
      : kind === "NETWORK"
        ? m.creator_studio_network()
        : m.creator_studio_company(),
  );
  const home = $derived(isGames ? "/app/games" : "/app/media");
  const parentHref = $derived(
    studio?.parent ? studioHref("COMPANY", studio.parent) : null,
  );
</script>

<svelte:head>
  <title
    >{studio
      ? `${studio.name} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#snippet grid()}
  <div class="mt-4">
    <CreatorWorksGrid query={worksQuery} bind:order shownKey={worksKey} />
  </div>
{/snippet}

{#snippet catalogue()}
  {#if types.length > 1}
    <Tabs
      tabs={types.map(([t, count]) => ({
        value: t,
        label: `${TAB_LABEL[t]()} · ${count}`,
      }))}
      current={type}
      onSelect={(t) => (chosenType = t as StudioTab)}
      label={m.creator_work_type()}
      idPrefix="studio-type" />
    <TabPanels current={type} idPrefix="studio-type">
      {@render grid()}
    </TabPanels>
  {:else if types.length === 1}
    <p class="timecode text-dim text-xs">
      {countLabel(types[0][0], types[0][1])}
    </p>
    {@render grid()}
  {:else}
    <EmptyState padding="py-12"><p>{m.creator_no_works()}</p></EmptyState>
  {/if}
{/snippet}

{#snippet about()}
  {#if studio?.description}
    <SideBlock title={m.work_about()}>
      <ClampedText
        text={studio.description}
        lines={layout.compact ? 4 : 9}
        class="text-soft whitespace-pre-line" />
    </SideBlock>
  {/if}
{/snippet}

{#snippet details()}
  {#if studio && (studio.headquarters || studio.country || studio.foundedYear || studio.parent || studio.homepage)}
    <SideBlock title={m.common_details()}>
      <dl>
        {#if studio.headquarters}
          <DetailRow label={m.creator_headquarters()}>
            {studio.headquarters}
          </DetailRow>
        {/if}
        {#if studio.country}
          <DetailRow label={m.creator_country()}>
            {formatRegion(studio.country)}
          </DetailRow>
        {/if}
        {#if studio.foundedYear}
          <DetailRow label={m.creator_founded()}>
            {studio.foundedYear}
          </DetailRow>
        {/if}
        {#if studio.parent}
          <DetailRow label={m.creator_parent()}>
            <CreatorNames refs={[studio.parent]} studio="COMPANY" />
          </DetailRow>
        {/if}
        {#if studio.homepage}
          <DetailRow label={m.common_links()}>
            <a
              href={studio.homepage}
              target="_blank"
              rel="noopener noreferrer"
              class="decoration-dim/50 hover:text-accent underline underline-offset-4 transition-colors hover:decoration-current">
              {m.media_official_site()}
            </a>
          </DetailRow>
        {/if}
      </dl>
    </SideBlock>
  {/if}
{/snippet}

{#if studioQuery.error}
  <div class="mx-auto max-w-5xl px-5 py-6 md:px-8">
    <Banner variant="error">{studioQuery.error}</Banner>
    <a href={home} onclick={goBack} class="btn btn-ghost mt-4">
      ← {m.common_back()}
    </a>
  </div>
{:else if studio && isUiV2()}
  <WorkStage
    title={studio.name}
    backdropUrl={null}
    coverUrl={studio.logoUrl}
    glowUrl={studio.knownFor.find((work) => work.coverUrl)?.coverUrl ?? null}
    square
    logo
    backHref={home}
    backLabel={m.common_back()}
    summary={kindLabel}>
    {#snippet pills()}
      <span class="stage-pill">{kindLabel}</span>
    {/snippet}
    {#if studio.headquarters || studio.country || studio.foundedYear}
      <p class="text-soft mt-2.5">
        {joinMeta(
          studio.headquarters,
          studio.country ? formatRegion(studio.country) : null,
          studio.foundedYear
            ? m.creator_founded_in({ year: studio.foundedYear })
            : null,
        )}
      </p>
    {/if}
  </WorkStage>
  <div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
    {#if layout.compact}
      <div class="mt-9 flex flex-col gap-10">
        {@render about()}
        <div>{@render catalogue()}</div>
        {@render details()}
      </div>
    {:else}
      <div class="mt-10 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
        <div class="min-w-0">{@render catalogue()}</div>
        <aside class="flex min-w-0 flex-col gap-10">
          {@render about()}
          {@render details()}
        </aside>
      </div>
    {/if}
    <footer class="text-dim mt-12 flex items-center gap-1.5 text-xs">
      <ProviderMark
        brand={isGames ? "igdb" : "tmdb"}
        decorative
        class="h-3 w-3 shrink-0" />
      {isGames ? m.datasource_igdb_notice() : m.datasource_tmdb_notice()}
    </footer>
  </div>
{:else if studio}
  <div class="mx-auto max-w-5xl px-5 pt-2 pb-10 md:px-8 md:pt-8">
    <PageHeader title={studio.name} back={home} backInHistory />

    <div
      class="md:grid md:grid-cols-[minmax(0,1fr)_17rem] md:items-start md:gap-x-10">
      <div
        class="grid min-w-0 grid-cols-[6rem_minmax(0,1fr)] gap-x-4 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-x-6">
        <!-- Logos are drawn for a light background, dark themes included. -->
        <div
          class="grid aspect-square place-items-center overflow-hidden rounded-xl bg-white p-3">
          {#if studio.logoUrl}
            <img
              src={studio.logoUrl}
              alt={studio.name}
              class="max-h-full max-w-full object-contain" />
          {:else}
            <span
              class="font-display text-center text-lg font-extrabold text-black">
              {studio.name}
            </span>
          {/if}
        </div>
        <div class="flex min-w-0 flex-col gap-1.5">
          <p class="text-dim text-sm">{kindLabel}</p>
          {#if studio.headquarters || studio.country || studio.foundedYear}
            <p class="timecode text-xs">
              {joinMeta(
                studio.headquarters,
                studio.country ? formatRegion(studio.country) : null,
                studio.foundedYear
                  ? m.creator_founded_in({ year: studio.foundedYear })
                  : null,
              )}
            </p>
          {/if}
          {#if studio.homepage}
            <div class="mt-1 flex flex-wrap gap-2">
              <a
                href={studio.homepage}
                target="_blank"
                rel="noopener noreferrer"
                class="border-border text-dim hover:border-accent hover:text-accent rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors">
                {m.media_official_site()}
              </a>
            </div>
          {/if}
          {#if studio.description}
            <ClampedText
              text={studio.description}
              lines={4}
              class="text-dim mt-2 text-sm whitespace-pre-line" />
          {/if}
        </div>
      </div>

      {#if studio.headquarters || studio.country || studio.foundedYear || studio.parent}
        <aside class="mt-6 md:mt-0">
          <DetailsCard>
            {#if studio.headquarters}
              <div>
                <dt class="timecode text-xs">{m.creator_headquarters()}</dt>
                <dd class="mt-0.5 text-sm">{studio.headquarters}</dd>
              </div>
            {/if}
            {#if studio.country}
              <div>
                <dt class="timecode text-xs">{m.creator_country()}</dt>
                <dd class="mt-0.5 text-sm">{formatRegion(studio.country)}</dd>
              </div>
            {/if}
            {#if studio.foundedYear}
              <div>
                <dt class="timecode text-xs">{m.creator_founded()}</dt>
                <dd class="mt-0.5 text-sm">{studio.foundedYear}</dd>
              </div>
            {/if}
            {#if studio.parent}
              <div>
                <dt class="timecode text-xs">{m.creator_parent()}</dt>
                <dd class="mt-0.5 text-sm font-semibold">
                  {#if parentHref}
                    <a
                      href={parentHref}
                      use:creatorPeek={{
                        ref: studio.parent,
                        studio: "COMPANY",
                      }}
                      class="decoration-dim/50 hover:text-accent underline underline-offset-4 transition-colors hover:decoration-current">
                      {studio.parent.name}
                    </a>
                  {:else}
                    {studio.parent.name}
                  {/if}
                </dd>
              </div>
            {/if}
          </DetailsCard>
        </aside>
      {/if}
    </div>

    <div class="mt-8">
      {@render catalogue()}
    </div>

    <p class="text-dim text-micro mt-8 flex items-center gap-1.5">
      <ProviderMark
        brand={isGames ? "igdb" : "tmdb"}
        decorative
        class="h-3 w-3 shrink-0 opacity-70" />
      {isGames ? m.datasource_igdb_notice() : m.datasource_tmdb_notice()}
    </p>
  </div>
{:else}
  <CreatorPageSkeleton cover="logo" backHref={home} />
{/if}
