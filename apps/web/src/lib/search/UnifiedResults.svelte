<script lang="ts">
  import { longpress } from "#lib/actions/longpress.js";
  import type {
    CreatorSearchHitDto,
    WorkSearchHitDto,
  } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { workKindLabel } from "#lib/chat/conversation-presentation.js";
  import { addWorkToLibrary } from "#lib/chat/work-library.js";
  import { workDomain } from "#lib/chat/work-library.js";
  import { DOMAINS, hasSquareCovers } from "#lib/constants/domains.js";
  import SelectionTick from "#lib/library/SelectionTick.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { joinMeta } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import StatusLine from "#lib/work/StatusLine.svelte";
  import type { WorkDomain } from "@loomkeep/shared/catalog";
  import type { Domain } from "@loomkeep/shared/enums";
  import { fade, fly, slide } from "svelte/transition";
  import { bestCover, bestMatch } from "./best-match";
  import BestResult from "./BestResult.svelte";
  import CreatorResults from "./CreatorResults.svelte";
  import {
    getSearchSelection,
    pressToSelect,
    selectableWork,
  } from "./search-selection.svelte.js";
  import { shelves } from "./unified-search";
  import { createWorkSearch } from "./work-search.svelte.js";

  // The "All" tab: the best match and the people beside it, then one
  // list per domain, in the user's order.
  let {
    query,
    order,
    creators,
    creatorsReady,
    onseeall,
    onSettled,
    onBest,
    onopencreator,
  }: {
    query: string;
    order: Domain[];
    /** The people, studios and franchises to show, once the works are known. */
    creators: { title: string; hits: CreatorSearchHitDto[] } | null;
    /** Their search answered, or won't: the best match can be told. */
    creatorsReady: boolean;
    onseeall: (domain: Domain) => void;
    /** Once the catalogues answered: how many works were found. */
    onSettled?: (count: number) => void;
    /** The best match's cover, once told; null while there is none. */
    onBest?: (coverUrl: string | null) => void;
    onopencreator?: (hit: CreatorSearchHitDto) => void;
  } = $props();

  /** People beside the best match, no taller than its cover. */
  const CREATORS_SHOWN = 3;

  const reduced = prefersReducedMotion();
  const selection = getSearchSelection();
  const search = createWorkSearch(() => query);
  const works = $derived(search.answer?.items ?? []);

  $effect(() => {
    if (search.enabled && (search.settled || search.error)) {
      onSettled?.(works.length);
    }
  });

  // Told once every answer is in: it would jump from one work to another.
  const settled = $derived(search.settled && creatorsReady);
  const best = $derived(
    settled ? bestMatch(query, works, creators?.hits ?? []) : null,
  );
  $effect(() => onBest?.(best ? bestCover(best) : null));
  const others = $derived(
    creators?.hits.filter((hit) => hit !== best?.hit) ?? [],
  );
  let unfolded = $state(false);
  $effect(() => {
    void query;
    unfolded = false;
  });

  const list = $derived(
    search.enabled
      ? shelves(
          order,
          search.answer && {
            ...search.answer,
            items: works.filter((hit) => hit !== best?.hit),
          },
          search.settled,
        )
      : [],
  );

  const addMut = createApiMutation(() => ({
    mutate: (hit: WorkSearchHitDto) => addWorkToLibrary(hit),
    invalidates: invalidate.all(
      invalidate.shown(keys.search.all()),
      invalidate.library(),
    ),
    errorToast: true,
  }));

  /** The list's own title says which domain it is; a video says its kind. */
  const line = (hit: WorkSearchHitDto, domain: Domain) =>
    joinMeta(domain === "MEDIA" ? workKindLabel(hit.kind) : hit.by, hit.year) ||
    workKindLabel(hit.kind);
</script>

{#if !search.enabled}
  <EmptyState art="search">{m.search_all_hint()}</EmptyState>
{:else if search.error}
  <Banner variant="error">{search.error}</Banner>
{:else if settled && !best && others.length === 0 && list.length === 0}
  <EmptyState art="search" title={m.common_no_results()} />
{:else}
  <div class="flex flex-col gap-9" use:longpress={pressToSelect(selection)}>
    {#if !settled || best || others.length > 0}
      <div
        class="grid gap-x-14 gap-y-8 {best && others.length === 0
          ? ''
          : 'lg:grid-cols-2'} md:items-end">
        {#if best}
          <div in:fade={{ duration: reduced ? 0 : 220 }}>
            <BestResult
              match={best}
              adding={addMut.loading}
              onadd={() => best.kind === "work" && addMut.mutate(best.hit)}
              onopen={onopencreator} />
          </div>
        {:else if !settled}
          <div
            class="flex items-center gap-4 md:items-end md:gap-6"
            aria-busy="true">
            <div class="skeleton aspect-2/3 w-26 shrink-0 rounded-xl md:w-37">
            </div>
            <div class="flex-1">
              <div class="skeleton h-3 w-28 rounded"></div>
              <div class="skeleton mt-3 h-9 w-3/4 rounded-lg"></div>
              <div class="skeleton mt-3 h-3 w-1/3 rounded"></div>
            </div>
          </div>
        {/if}
        {#if creators && others.length > 0}
          <div class="min-w-0">
            <CreatorResults
              hits={others.slice(0, CREATORS_SHOWN)}
              title={creators.title}
              column
              onopen={onopencreator} />
            {#if others.length > CREATORS_SHOWN && !unfolded}
              <button
                type="button"
                class="link-accent mt-2 block"
                onclick={() => (unfolded = true)}>
                {others.length === CREATORS_SHOWN + 1
                  ? m.common_see_more()
                  : m.work_see_more_count({
                      count: others.length - CREATORS_SHOWN,
                    })}
              </button>
            {/if}
          </div>
        {/if}
        {#if unfolded}
          <!-- Across the page rather than down the column: the best match
               stays level with the people beside it. -->
          <div
            class="md:col-span-full"
            in:slide={{ duration: reduced ? 0 : 260 }}>
            <CreatorResults
              hits={others.slice(CREATORS_SHOWN)}
              onopen={onopencreator} />
          </div>
        {/if}
      </div>
    {/if}

    <div
      class="grid gap-x-14 gap-y-8 md:max-lg:grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] lg:grid-cols-2">
      {#each list as shelf (shelf.domain)}
        {@const domain = DOMAINS[shelf.domain]}
        <section
          aria-labelledby="shelf-{shelf.domain}"
          class="min-w-0"
          in:fade={{ duration: reduced ? 0 : 180 }}>
          <header class="mb-2 flex items-center gap-2.5">
            <span style:color={domain.accent}>
              <Icon name={domain.icon} class="h-5 w-5" />
            </span>
            <h2
              id="shelf-{shelf.domain}"
              class="font-display text-xl leading-tight font-bold">
              {domain.label}
            </h2>
            {#if shelf.state === "results"}
              <button
                type="button"
                class="link-accent ml-auto"
                aria-describedby="shelf-{shelf.domain}"
                onclick={() => onseeall(shelf.domain)}>
                {m.common_view_all()}
              </button>
            {/if}
          </header>

          {#if shelf.state === "results"}
            <ul>
              {#each shelf.hits as hit (hit.href)}
                {@const status = hit.status
                  ? {
                      domain: shelf.domain as WorkDomain,
                      status: hit.status,
                      movie: hit.kind === "MOVIE",
                    }
                  : null}
                {@const picked = !!selection?.has(hit.href)}
                <li
                  in:fly={{ y: 6, duration: reduced ? 0 : 200 }}
                  data-search-work={hit.href}
                  data-tracked={status ? "" : undefined}
                  class="relative -mx-2 grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3.5 rounded-xl px-2 py-1.5 transition-[background-color,opacity] duration-150 {picked
                    ? 'bg-accent/10'
                    : ''} {selection?.active && status
                    ? 'opacity-40'
                    : 'hover:bg-surface-2'}">
                  <a
                    href={hit.href}
                    use:selectableWork={{
                      selection,
                      href: hit.href,
                      tracked: !!status,
                    }}
                    class="absolute inset-0 rounded-xl"
                    aria-label={hit.title}></a>
                  <span class="overflow-hidden rounded-lg">
                    <Poster
                      src={hit.imageUrl}
                      title={hit.title}
                      alt=""
                      caption={false}
                      square={hasSquareCovers(workDomain(hit.kind))}
                      adult={hit.isAdult} />
                  </span>
                  <span class="min-w-0">
                    <span class="block truncate font-semibold">
                      {hit.title}
                    </span>
                    <span class="text-dim block truncate text-sm">
                      <StatusLine {status} text={line(hit, shelf.domain)} />
                    </span>
                  </span>
                  {#if status}
                    <span
                      role="img"
                      title={m.search_result_already_added()}
                      aria-label={m.search_result_already_added()}
                      class="text-accent grid h-9 w-9 place-items-center">
                      <Icon name="check" class="h-5 w-5" />
                    </span>
                  {:else if selection?.active}
                    <SelectionTick
                      on={picked}
                      class="pointer-events-none relative mr-1 h-7 w-7" />
                  {:else}
                    <button
                      type="button"
                      title={m.search_result_add()}
                      aria-label={m.chat_work_add({ title: hit.title })}
                      class="bg-surface-2 hover:bg-border relative grid h-9 w-9 place-items-center rounded-[10px] transition-[background-color,transform] duration-150 after:absolute after:-inset-1 active:scale-95"
                      disabled={addMut.loading}
                      onclick={() => addMut.mutate(hit)}>
                      <Icon name="plus" class="h-4.5 w-4.5" />
                    </button>
                  {/if}
                </li>
              {/each}
            </ul>
          {:else if shelf.state === "loading"}
            <div class="flex flex-col gap-2.5" aria-busy="true">
              {#each { length: 3 } as _, i (i)}
                <div class="flex items-center gap-3.5 py-1.5">
                  <div class="skeleton aspect-2/3 w-11 rounded-lg"></div>
                  <div class="flex-1">
                    <div class="skeleton h-3.5 w-1/2 rounded"></div>
                    <div class="skeleton mt-2 h-3 w-1/4 rounded"></div>
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <p class="text-dim text-sm">{m.search_catalog_unavailable()}</p>
          {/if}
        </section>
      {/each}
    </div>
  </div>
{/if}
