<script lang="ts">
  // The peek a steady hover on a person's or a studio's name opens (see
  // peek.svelte.ts): who they are and what they're known for, without
  // leaving the page. It reads the page's own query, so "See their page"
  // opens it loaded.
  import { afterNavigate } from "$app/navigation";
  import { getPersonPage, getStudioPage } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { TOOLTIP_Z_INDEX } from "#lib/ui/overlay-layers.js";
  import Poster from "#lib/work/Poster.svelte";
  import {
    creatorHref,
    studioHref,
    workHref,
  } from "#lib/creators/creator-href.js";
  import { formatRegion, joinMeta } from "#lib/ui/format.js";
  import { lifeYears } from "#lib/creators/life-years.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fade, scale } from "svelte/transition";
  import { peek, peekPanel, type PeekTarget } from "./peek.svelte";
  import { peekPosition } from "./peek-position";
  import { peekWorks } from "./peek-works";

  const reduced = prefersReducedMotion();

  // Kept through the closing fade, after `peek.target` is gone.
  let shown = $state<PeekTarget | null>(null);
  $effect(() => {
    if (peek.open && peek.target) shown = peek.target;
  });

  const loading = $derived(peek.target ?? shown);
  const personQuery = createApiQuery(() => ({
    key: keys.creators.person(loading?.ref.source ?? "", loading?.ref.id ?? ""),
    fetch: () => getPersonPage(loading!.ref.source, loading!.ref.id),
    enabled: !!loading && !loading.studio && !!creatorHref(loading.ref),
  }));
  const studioQuery = createApiQuery(() => ({
    key: keys.creators.studio(
      loading?.studio ?? "",
      loading?.ref.source ?? "",
      loading?.ref.id ?? "",
    ),
    fetch: () =>
      getStudioPage(loading!.studio!, loading!.ref.source, loading!.ref.id),
    enabled: !!loading?.studio && !!studioHref(loading.studio, loading.ref),
  }));
  const person = $derived(
    !shown?.studio && personQuery.data?.id === shown?.ref.id
      ? personQuery.data
      : undefined,
  );
  const studio = $derived(
    shown?.studio && studioQuery.data?.id === shown.ref.id
      ? studioQuery.data
      : undefined,
  );
  const loaded = $derived(person ?? studio);

  const href = $derived(
    shown
      ? shown.studio
        ? studioHref(shown.studio, shown.ref)
        : creatorHref(shown.ref)
      : null,
  );
  const photo = $derived(
    studio ? studio.logoUrl : (person?.photoUrl ?? shown?.photoUrl ?? null),
  );
  const role = $derived(
    shown?.studio === "NETWORK"
      ? m.creator_studio_network()
      : shown?.studio === "COMPANY"
        ? shown.ref.source === "igdb"
          ? m.creator_studio_game_company()
          : m.creator_studio_company()
        : shown?.role,
  );
  const meta = $derived(
    person
      ? joinMeta(
          lifeYears(person.birthday, person.deathday),
          person.placeOfBirth,
        )
      : studio
        ? joinMeta(
            studio.country ? formatRegion(studio.country) : null,
            studio.movieCount
              ? m.creator_count_movies({ count: studio.movieCount })
              : null,
            studio.seriesCount
              ? m.creator_count_series({ count: studio.seriesCount })
              : null,
            studio.developedCount
              ? m.creator_count_developed({ count: studio.developedCount })
              : null,
            studio.publishedCount
              ? m.creator_count_published({ count: studio.publishedCount })
              : null,
          )
        : null,
  );
  const works = $derived(person ? peekWorks(person) : (studio?.knownFor ?? []));

  const v2 = isUiV2();

  let panelWidth = $state(0);
  let panelHeight = $state(0);
  const position = $derived.by(() => {
    if (!shown || !peek.open) return null;
    return peekPosition(
      shown.anchor.getBoundingClientRect(),
      { width: panelWidth, height: panelHeight },
      { width: innerWidth, height: innerHeight },
    );
  });

  afterNavigate(() => peekPanel.close());
</script>

<svelte:window
  onkeydown={(e) => e.key === "Escape" && peek.open && peekPanel.close()}
  onscrollcapture={() => peek.open && peekPanel.close()} />

{#if peek.open && shown && href && v2}
  <div
    role="dialog"
    aria-labelledby="creator-peek-name"
    bind:offsetWidth={panelWidth}
    bind:offsetHeight={panelHeight}
    onpointerenter={() => peekPanel.hold()}
    onpointerleave={(e) => e.pointerType !== "touch" && peekPanel.leave()}
    in:scale={{ duration: reduced ? 0 : 200, start: 0.96 }}
    out:fade={{ duration: reduced ? 0 : 150 }}
    style="top: {position?.top ?? 0}px; left: {position?.left ??
      0}px; z-index: {TOOLTIP_Z_INDEX}; transform-origin: {position?.above
      ? 'bottom'
      : 'top'} left;"
    class="bg-surface fixed w-82 max-w-[calc(100vw-1rem)] overflow-hidden rounded-[20px] shadow-2xl shadow-black/60">
    <div class="flex items-center gap-4 p-4 pb-3">
      {#if shown.studio}
        <!-- Logos are drawn for a light background, dark themes included. -->
        <div
          class="grid h-20 w-23 shrink-0 place-items-center overflow-hidden rounded-[13px] bg-white p-2.5">
          {#if photo}
            <img
              src={photo}
              alt=""
              class="max-h-full max-w-full object-contain" />
          {/if}
        </div>
      {:else}
        <div
          class="bg-surface-2 aspect-2/3 w-23 shrink-0 overflow-hidden rounded-[13px]"
          data-creator-portrait>
          {#if photo}
            <img src={photo} alt="" class="h-full w-full object-cover" />
          {/if}
        </div>
      {/if}
      <div class="min-w-0">
        {#if role}
          <p class="text-dim truncate text-sm">{role}</p>
        {/if}
        <p
          id="creator-peek-name"
          class="font-display text-xl leading-tight font-extrabold text-balance">
          {shown.ref.name}
        </p>
        {#if meta}
          <p class="text-dim mt-1 text-sm">{meta}</p>
        {/if}
      </div>
    </div>

    {#if loaded?.description}
      <p class="text-soft line-clamp-3 px-4 text-sm">{loaded.description}</p>
    {:else if !loaded}
      <div class="flex flex-col gap-1.5 px-4" aria-hidden="true">
        <div class="skeleton h-3 w-full rounded"></div>
        <div class="skeleton h-3 w-5/6 rounded"></div>
      </div>
    {/if}

    {#if works.length > 0}
      <ul
        class="grid grid-cols-4 gap-2 px-4 pt-3"
        aria-label={m.media_known_for()}>
        {#each works as work (`${work.type}:${work.sourceId}`)}
          <li>
            <a
              href={workHref(work)}
              aria-label={work.title}
              class="block overflow-hidden rounded-lg transition-[scale] duration-200 ease-(--ease-pop) hover:scale-105 motion-reduce:transition-none">
              <Poster src={work.coverUrl} title={work.title} alt="" />
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    <a
      {href}
      class="bg-surface-2 mt-4 flex items-center justify-between px-4 py-3 font-semibold transition-colors hover:bg-(--surface-2-hover)">
      {m.creator_see_page()}
      <Icon name="chevron-right" class="text-dim h-4.5 w-4.5" />
    </a>
  </div>
{:else if peek.open && shown && href}
  <div
    role="dialog"
    aria-labelledby="creator-peek-name"
    bind:offsetWidth={panelWidth}
    bind:offsetHeight={panelHeight}
    onpointerenter={() => peekPanel.hold()}
    onpointerleave={(e) => e.pointerType !== "touch" && peekPanel.leave()}
    in:scale={{ duration: reduced ? 0 : 200, start: 0.96 }}
    out:fade={{ duration: reduced ? 0 : 150 }}
    style="top: {position?.top ?? 0}px; left: {position?.left ??
      0}px; z-index: {TOOLTIP_Z_INDEX}; transform-origin: {position?.above
      ? 'bottom'
      : 'top'} left;"
    class="border-border bg-surface fixed w-[21rem] max-w-[calc(100vw-1rem)] rounded-xl border p-3.5 shadow-xl">
    <div class="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-3">
      {#if shown.studio}
        <!-- Logos are drawn for a light background, dark themes included. -->
        <div
          class="grid aspect-square place-items-center overflow-hidden rounded-lg bg-white p-1.5">
          {#if photo}
            <img
              src={photo}
              alt=""
              class="max-h-full max-w-full object-contain" />
          {/if}
        </div>
      {:else}
        <div
          class="bg-surface-2 aspect-2/3 overflow-hidden rounded-lg"
          data-creator-portrait>
          {#if photo}
            <img src={photo} alt="" class="h-full w-full object-cover" />
          {/if}
        </div>
      {/if}
      <div class="min-w-0">
        {#if role}
          <p class="text-dim truncate text-xs">{role}</p>
        {/if}
        <p
          id="creator-peek-name"
          class="font-display text-lg leading-tight font-bold text-balance">
          {shown.ref.name}
        </p>
        {#if meta}
          <p class="timecode mt-1 text-xs">{meta}</p>
        {/if}
      </div>
    </div>

    {#if loaded?.description}
      <p class="text-dim mt-3 line-clamp-3 text-sm">{loaded.description}</p>
    {:else if !loaded}
      <div class="mt-3 flex flex-col gap-1.5" aria-hidden="true">
        <div class="skeleton h-3 w-full rounded"></div>
        <div class="skeleton h-3 w-5/6 rounded"></div>
      </div>
    {/if}

    {#if works.length > 0}
      <p class="timecode mt-3 text-xs">{m.media_known_for()}</p>
      <ul class="mt-1.5 grid grid-cols-4 gap-1.5">
        {#each works as work (`${work.type}:${work.sourceId}`)}
          <li>
            <a
              href={workHref(work)}
              aria-label={work.title}
              class="hover:border-accent block overflow-hidden rounded-md border border-transparent transition-colors">
              <Poster src={work.coverUrl} title={work.title} alt="" />
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="mt-3 flex justify-end">
      <a {href} class="btn btn-primary">{m.creator_see_page()}</a>
    </div>
  </div>
{/if}
