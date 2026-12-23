<script lang="ts">
  import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
  import { workDomain } from "#lib/chat/work-library.js";
  import { workKindLabel } from "#lib/chat/conversation-presentation.js";
  import { m } from "#lib/paraglide/messages.js";
  import { joinMeta } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { statusText } from "#lib/work/work-status.js";
  import type { WorkDomain } from "@loomkeep/shared/catalog";
  import type { BestMatch } from "./best-match";
  import {
    creatorHitHref,
    creatorHitLine,
    creatorInitials,
  } from "./creator-search";
  import {
    getSearchSelection,
    selectableWork,
  } from "./search-selection.svelte.js";

  // What the search most likely meant, large, in its cover's light.
  let {
    match,
    adding,
    onadd,
    onopen,
  }: {
    match: BestMatch;
    adding: boolean;
    onadd: () => void;
    onopen?: (creator: CreatorSearchHitDto) => void;
  } = $props();

  const selection = getSearchSelection();

  const work = $derived(match.kind === "work" ? match.hit : null);
  const creator = $derived(match.kind === "creator" ? match.hit : null);
  const name = $derived(work ? work.title : creator!.name);
  const href = $derived(work ? work.href : creatorHitHref(creator!));
  const image = $derived(
    work
      ? work.imageUrl
      : creator!.kind === "FRANCHISE"
        ? (creator!.covers[0] ?? null)
        : creator!.imageUrl,
  );
  const status = $derived(
    work?.status
      ? statusText({
          domain: workDomain(work.kind) as WorkDomain,
          status: work.status,
          movie: work.kind === "MOVIE",
        })
      : null,
  );
  const size = $derived(
    name.length <= 18
      ? "text-3xl md:text-5xl"
      : name.length <= 40
        ? "text-2xl md:text-4xl"
        : "text-xl md:text-3xl",
  );
</script>

<div
  data-search-work={work?.href}
  data-tracked={work?.status ? "" : undefined}
  class="group/best relative flex items-center gap-4 md:items-end md:gap-6">
  <span
    class="relative isolate shrink-0 {creator?.kind === 'STUDIO' ||
    work?.kind === 'MUSIC'
      ? 'w-28 md:w-40'
      : 'w-26 md:w-37'}">
    {#if image}
      <img
        src={image}
        alt=""
        aria-hidden="true"
        class="absolute inset-0 -z-1 h-full w-full scale-105 rounded-xl opacity-40 blur-2xl saturate-150 dark:opacity-65" />
    {/if}
    <span
      class="block overflow-hidden rounded-xl transition-transform duration-200 ease-out group-hover/best:-translate-y-1 motion-reduce:transition-none {work &&
      selection?.has(work.href)
        ? 'ring-btn ring-3'
        : ''}">
      {#if creator?.kind === "STUDIO" && image}
        <img
          src={image}
          alt=""
          class="aspect-square w-full bg-white object-contain p-4" />
      {:else if creator && !image}
        <span
          class="bg-surface-2 text-dim font-display grid aspect-square place-items-center text-4xl font-bold">
          {creatorInitials(name)}
        </span>
      {:else}
        <Poster
          src={image}
          title={name}
          alt=""
          square={work?.kind === "MUSIC"} />
      {/if}
    </span>
  </span>

  <div class="min-w-0">
    <p class="text-dim text-sm">{m.search_best_result()}</p>
    <h2
      class="font-display mt-1 line-clamp-3 leading-[1.06] font-extrabold tracking-tight text-balance {size}">
      {#if work}
        <a
          {href}
          class="after:absolute after:inset-0"
          use:selectableWork={{ selection, href, tracked: !!work.status }}>
          {name}
        </a>
      {:else}
        <a
          {href}
          class="after:absolute after:inset-0"
          onclick={() => onopen?.(creator!)}>
          {name}
        </a>
      {/if}
    </h2>
    <p class="text-soft mt-2">
      {work
        ? joinMeta(workKindLabel(work.kind), work.by, work.year)
        : creatorHitLine(creator!)}
    </p>
    {#if status}
      <p class="mt-1.5 flex items-center gap-1.5 font-semibold {status.tone}">
        <Icon name="check" class="h-4.5 w-4.5" />
        {status.label}
      </p>
    {:else if work && !selection?.active}
      <button
        type="button"
        class="btn btn-primary relative mt-3.5"
        disabled={adding}
        onclick={onadd}>
        <Icon name="plus" class="h-4.5 w-4.5" />
        {m.library_add()}
      </button>
    {:else if creator?.kind === "PERSON" && creator.covers.length > 0}
      <div class="mt-3.5 flex gap-2" aria-hidden="true">
        {#each creator.covers as cover (cover)}
          <img
            src={cover}
            alt=""
            loading="lazy"
            decoding="async"
            class="bg-surface-2 aspect-2/3 w-11 rounded-lg object-cover md:w-14" />
        {/each}
      </div>
    {/if}
  </div>
</div>
