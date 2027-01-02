<script lang="ts">
  import { jobsLabel } from "#lib/creators/job-labels.js";
  import { imdbPersonUrl, wikidataUrl } from "#lib/constants/external-links.js";
  import WikipediaCredit from "#lib/work/stage/WikipediaCredit.svelte";
  import type {
    CreatorWorkDto,
    PersonPageDto,
  } from "#lib/api/generated/contracts.js";
  import { workHref } from "#lib/creators/creator-href.js";
  import CreatorTiles from "#lib/creators/CreatorTiles.svelte";
  import { GROUP_LABELS, MENTION_LABELS } from "#lib/creators/group-labels.js";
  import { lifeYears } from "#lib/creators/life-years.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { DATE_MEDIUM_OPTIONS, formatDate, joinMeta } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import TileGrid from "#lib/work/TileGrid.svelte";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import WorkProgress from "#lib/work/stage/WorkProgress.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import { slide } from "svelte/transition";
  import type { PersonCredits } from "../person-credits.svelte.js";
  import type { WorkOrder } from "../person-page";
  import { personProgress } from "../person-progress";

  // A person's page, built like a work's.
  let {
    person,
    credits,
    home,
    orderOptions,
    shownKey,
    worksPending = false,
    worksError = null,
  }: {
    person: PersonPageDto;
    credits: PersonCredits;
    home: string;
    orderOptions: SelectOption[];
    shownKey: readonly unknown[];
    /** The works are still being read: `person` only says who they are. */
    worksPending?: boolean;
    worksError?: string | null;
  } = $props();

  const MENTIONS_SHOWN = 6;
  const reduced = prefersReducedMotion();
  const isAuthor = $derived(person.source === "openlibrary");
  const isArtist = $derived(person.source === "musicbrainz");

  let allMentions = $state(false);

  const trade = $derived(
    isAuthor
      ? m.book_author()
      : isArtist
        ? person.isGroup
          ? m.creator_band()
          : m.creator_artist()
        : person.knownFor && GROUP_LABELS[person.knownFor](),
  );
  const progress = $derived(personProgress(credits.group?.works ?? []));

  const links = $derived(
    [
      person.homepage && {
        label: m.media_official_site(),
        url: person.homepage,
      },
      person.imdbId && {
        label: "IMDb ↗",
        url: imdbPersonUrl(person.imdbId),
      },
      person.wikidataId && {
        label: "Wikidata ↗",
        url: wikidataUrl(person.wikidataId),
      },
    ].filter((link) => !!link),
  );

  /** A year alone when that's all the source knows. */
  const personDate = (date: string) =>
    date.length === 4 ? date : formatDate(date, DATE_MEDIUM_OPTIONS);

  const episodes = (work: CreatorWorkDto) =>
    work.type === "SERIES" && work.episodeCount
      ? `${work.episodeCount} ${m.media_episode_short()}`
      : null;

  function credit(work: CreatorWorkDto): string {
    if (work.domain === "MUSIC") return "";
    if (work.domain === "BOOKS") {
      const count = work.editionCount;
      return count
        ? `${count} ${count > 1 ? m.creator_edition_plural() : m.creator_edition_singular()}`
        : "";
    }
    const group = credits.group?.key;
    const role = group === "ACTING" ? work.character : jobsLabel(work.jobs);
    // Under "Directing", "Director" says nothing more.
    const repeated = group === "DIRECTING" && role === m.creator_job_director();
    return joinMeta(repeated ? null : role, episodes(work));
  }

  const linkClass =
    "ink-link decoration-dim/50 hover:text-accent underline underline-offset-4 transition-colors hover:decoration-current";
</script>

<WorkStage
  title={person.name}
  backdropUrl={null}
  coverUrl={person.photoUrl}
  backHref={home}
  backLabel={m.common_back()}
  summary={joinMeta(trade, progress?.title)}>
  {#snippet pills()}
    {#if trade}<span class="stage-pill">{trade}</span>{/if}
  {/snippet}
  {#if person.birthday || person.deathday || person.placeOfBirth}
    <p class="text-soft mt-2.5">
      {joinMeta(
        lifeYears(person.birthday, person.deathday),
        person.placeOfBirth,
      )}
    </p>
  {/if}
</WorkStage>

{#snippet bio()}
  {#if person.description}
    <SideBlock title={m.creator_biography()}>
      <ClampedText
        text={person.description}
        lines={layout.compact ? 4 : 9}
        class="text-soft whitespace-pre-line" />
      {#if isAuthor}
        <p class="text-dim mt-2 text-xs">{m.creator_bio_english()}</p>
      {/if}
      {#if person.descriptionSource}
        <WikipediaCredit
          url={person.descriptionSource.url}
          lang={person.descriptionSource.lang}
          {linkClass} />
      {/if}
    </SideBlock>
  {/if}
{/snippet}

{#snippet details()}
  {#if person.birthday || person.deathday || person.alsoKnownAs.length + links.length > 0}
    <SideBlock title={m.common_details()}>
      <dl>
        {#if person.birthday}
          <DetailRow
            label={person.isGroup ? m.creator_formed() : m.creator_born()}>
            {personDate(person.birthday)}
          </DetailRow>
        {/if}
        {#if person.deathday}
          <DetailRow
            label={person.isGroup ? m.creator_split() : m.creator_died()}>
            {personDate(person.deathday)}
          </DetailRow>
        {/if}
        {#if person.alsoKnownAs.length > 0}
          <DetailRow label={m.creator_also_known_as()}>
            <span class="wrap-anywhere">
              {person.alsoKnownAs.slice(0, 3).join(", ")}
            </span>
          </DetailRow>
        {/if}
        {#if links.length > 0}
          <DetailRow label={m.common_links()}>
            <ul>
              {#each links as link (link.url)}
                <li>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    class={linkClass}>
                    {link.label}
                  </a>
                </li>
              {/each}
            </ul>
          </DetailRow>
        {/if}
      </dl>
    </SideBlock>
  {/if}
{/snippet}

{#snippet groupContent()}
  <div class="mt-4 mb-5 flex flex-wrap items-center gap-2.5">
    {#if credits.typesMixed}
      <SegmentedControl
        options={[
          { value: "ALL", label: m.common_all() },
          { value: "MOVIE", label: m.media_movies() },
          { value: "SERIES", label: m.media_series_plural() },
        ]}
        value={credits.type}
        onChange={(value) => (credits.type = value)}
        label={m.creator_work_type()} />
    {/if}
    <button
      type="button"
      class="chip bg-surface inline-flex items-center gap-1.5"
      class:chip-on={credits.inLibrary}
      aria-pressed={credits.inLibrary}
      onclick={() => (credits.inLibrary = !credits.inLibrary)}>
      <Icon
        name={credits.inLibrary ? "check" : "library"}
        class="h-4.5 w-4.5" />
      {m.creator_in_library()}
    </button>
    <div class="text-dim ml-auto text-sm">
      <Combobox
        inline
        label={m.common_sort()}
        options={orderOptions}
        values={[credits.order]}
        onChange={(v) =>
          (credits.order = (v[0] as WorkOrder) ?? credits.order)} />
    </div>
  </div>

  <div class="flex flex-col gap-10">
    {#each credits.shelves.series as block (block.key)}
      <SideBlock title={block.name} note={String(block.works.length)}>
        <CreatorTiles works={block.works} {shownKey} note={credit} volumes />
      </SideBlock>
    {/each}
    {#if credits.shelves.others.length > 0 && credits.shelves.series.length > 0}
      <SideBlock
        title={m.creator_other_works()}
        note={String(credits.shelves.others.length)}>
        <CreatorTiles works={credits.shelves.others} {shownKey} note={credit} />
      </SideBlock>
    {:else if credits.shelves.others.length > 0}
      <CreatorTiles works={credits.shelves.others} {shownKey} note={credit} />
    {/if}
    {#if credits.shorts.length > 0}
      <SideBlock
        title={m.creator_shorts()}
        note={String(credits.shorts.length)}>
        <CreatorTiles works={credits.shorts} {shownKey} note={credit} />
      </SideBlock>
    {/if}
  </div>
  {#if credits.works.length === 0}
    <EmptyState padding="py-12"><p>{m.creator_no_match()}</p></EmptyState>
  {/if}
{/snippet}

{#snippet works()}
  {#if worksError && !credits.group}
    <EmptyState padding="py-12"><p>{worksError}</p></EmptyState>
  {:else if worksPending}
    <TileGrid loading={12} />
  {:else if credits.group}
    <div>
      {#if credits.tabs.length > 1}
        <Tabs
          tabs={credits.tabs.map((g) => ({
            value: g.key,
            label: `${GROUP_LABELS[g.key]()} · ${g.works.length}`,
          }))}
          current={credits.group.key}
          onSelect={credits.openGroup}
          label={m.creator_roles()}
          idPrefix="creator-group" />
        <TabPanels current={credits.group.key} idPrefix="creator-group">
          {@render groupContent()}
        </TabPanels>
      {:else}
        {@render groupContent()}
      {/if}
    </div>
  {:else if credits.mentionCount === 0}
    <EmptyState padding="py-12"><p>{m.creator_no_works()}</p></EmptyState>
  {/if}
{/snippet}

{#snippet mentionRow(work: CreatorWorkDto)}
  <li>
    <a
      href={workHref(work)}
      class="hover:bg-surface-2 -mx-2 grid min-h-10 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-baseline gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150">
      <span class="text-dim text-sm">{work.year ?? "—"}</span>
      <span class="truncate font-semibold">{work.title}</span>
      <span class="text-dim text-sm whitespace-nowrap">
        {joinMeta(MENTION_LABELS[work.kind]?.(), episodes(work))}
      </span>
    </a>
  </li>
{/snippet}

{#snippet mentionChips()}
  <div
    class="flex flex-wrap gap-1"
    role="group"
    aria-label={m.creator_mention_kind()}>
    {#each [null, ...credits.mentionKinds] as kind (kind)}
      {@const on = credits.mentionKind === kind}
      <button
        type="button"
        class="chip"
        class:chip-on={on}
        aria-pressed={on}
        onclick={() => (credits.mentionKind = kind)}>
        {kind ? MENTION_LABELS[kind]?.() : m.common_all()}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet mentions()}
  {#if credits.mentionCount > 0}
    {@const rows = "grid gap-x-10 md:grid-cols-2"}
    <SideBlock
      title={isAuthor ? m.creator_collections() : m.creator_mentions()}
      note={String(credits.mentionCount)}>
      {#if credits.mentionKinds.length > 1}
        <div class="mb-2 -ml-3">{@render mentionChips()}</div>
      {/if}
      <ul class={rows}>
        {#each credits.mentions.slice(0, MENTIONS_SHOWN) as work (`${work.type}:${work.sourceId}`)}
          {@render mentionRow(work)}
        {/each}
      </ul>
      {#if credits.mentions.length > MENTIONS_SHOWN}
        {#if allMentions}
          <ul class={rows} in:slide={{ duration: reduced ? 0 : 260 }}>
            {#each credits.mentions.slice(MENTIONS_SHOWN) as work (`${work.type}:${work.sourceId}`)}
              {@render mentionRow(work)}
            {/each}
          </ul>
        {/if}
        <SeeMore
          expanded={allMentions}
          onclick={() => (allMentions = true)}
          more={m.creator_mentions_all({ count: credits.mentions.length })}
          ruled
          class="mt-3" />
      {/if}
    </SideBlock>
  {/if}
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  {#if progress}
    <div class="mt-8"><WorkProgress {...progress} /></div>
  {/if}

  {#if layout.oneColumn}
    <div class="mt-9 flex flex-col gap-10">
      {@render bio()}
      {@render works()}
      {@render mentions()}
      {@render details()}
    </div>
  {:else}
    <div class="mt-10 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
      <div class="flex min-w-0 flex-col gap-11">
        {@render works()}
        {@render mentions()}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">
        {@render bio()}
        {@render details()}
      </aside>
    </div>
  {/if}

  <footer class="text-dim mt-12 flex flex-col gap-1.5 text-xs">
    {#if person.rareCount > 0 && !credits.inLibrary}
      <p>
        {m.creator_rare_count({ count: person.rareCount })}
        <a
          href={`https://openlibrary.org/authors/${person.id}`}
          target="_blank"
          rel="noopener noreferrer"
          class={linkClass}>
          {m.book_open_library_link()}
        </a>
      </p>
    {/if}
    {#if person.photoCredit}
      {@const photo = person.photoCredit}
      <p>
        <a
          href={photo.pageUrl}
          target="_blank"
          rel="noopener noreferrer"
          class={linkClass}>
          {photo.author
            ? m.creator_photo_by({ author: photo.author })
            : m.creator_photo()} ↗
        </a>,
        {#if photo.licenseUrl}
          <a
            href={photo.licenseUrl}
            target="_blank"
            rel="noopener noreferrer license"
            class={linkClass}>
            {photo.license} ↗
          </a>
        {:else}
          {photo.license}
        {/if}
      </p>
    {/if}
    {#if person.source === "tmdb"}
      <p class="flex items-center gap-1.5">
        <ProviderMark brand="tmdb" decorative class="h-3 w-3 shrink-0" />
        {m.datasource_tmdb_notice()}
      </p>
    {/if}
  </footer>
</div>
