<script lang="ts">
  import type { StatsWorkDto } from "#lib/api/generated/contracts.js";
  import { formatRating } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Modal from "#lib/ui/Modal.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { STATS_DOMAIN_LABEL } from "./stats-domain";

  let {
    title,
    works,
    loading,
    error = null,
    onclose,
  }: {
    title: string;
    works: StatsWorkDto[];
    loading: boolean;
    error?: string | null;
    onclose: () => void;
  } = $props();

  const v2 = isUiV2();
  const ratings = $derived(
    works.flatMap((work) => (work.rating === null ? [] : [work.rating])),
  );
  // A bar of the ratings holds one rating: its average says nothing.
  const average = $derived(
    new Set(ratings).size > 1
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : null,
  );
  const summary = $derived.by(() => {
    if (!v2 || loading || error || works.length === 0) return undefined;
    const count =
      works.length === 1
        ? m.stats_works_count_one()
        : m.stats_works_count_many({ count: works.length });
    if (average === null) return count;
    const shown = formatRating(Math.round(average * 10) / 10);
    return ratings.length === works.length
      ? `${count}, ${m.stats_works_average({ average: shown })}`
      : `${count}, ${m.stats_works_average_of({ average: shown, count: ratings.length })}`;
  });
</script>

<Modal {title} description={summary} wide={v2} {onclose}>
  {#if error}
    <p class="text-danger text-sm">{error}</p>
  {:else if loading && v2}
    <div class="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-5">
      {#each { length: 5 } as _, i (i)}
        <div class="skeleton aspect-2/3 rounded-[11px]"></div>
      {/each}
    </div>
  {:else if loading}
    <ul class="flex flex-col gap-3">
      {#each { length: 4 } as _, i (i)}
        <li class="flex items-center gap-3">
          <div class="skeleton h-16 w-11 shrink-0 rounded"></div>
          <div class="flex-1 space-y-2">
            <div class="skeleton h-3.5 w-3/4 rounded"></div>
            <div class="skeleton h-3 w-1/3 rounded"></div>
          </div>
        </li>
      {/each}
    </ul>
  {:else if works.length === 0}
    <p class="text-dim text-sm">{m.common_nothing_yet()}</p>
  {:else if v2}
    <ul class="grid grid-cols-3 items-start gap-x-3 gap-y-4 sm:grid-cols-5">
      {#each works as work (work.href)}
        <li>
          <a href={work.href} class="group block">
            <span class="relative block">
              <Poster
                src={work.imageUrl}
                title={work.title}
                alt=""
                caption={false}
                square={work.domain === "MUSIC"}
                class="rounded-[11px] transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
              {#if work.rating !== null}
                <span
                  class="font-display text-accent absolute right-1.5 bottom-1.5 rounded-lg bg-black/85 px-1.5 py-0.5 text-sm font-extrabold transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none">
                  {formatRating(work.rating)}
                </span>
              {/if}
            </span>
            <span
              class="mt-1.5 line-clamp-2 text-sm leading-tight font-semibold">
              {work.title}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <ul class="flex max-h-96 flex-col gap-1 overflow-y-auto">
      {#each works as w (w.href)}
        <li>
          <a
            href={w.href}
            class="hover:bg-surface-2 flex items-center gap-3 rounded-lg p-2">
            <Poster
              src={w.imageUrl}
              title={w.title}
              alt=""
              class="w-11! rounded" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-semibold">
                {w.title}
              </span>
              <span class="text-dim text-xs">
                {STATS_DOMAIN_LABEL[w.domain]}{#if w.rating !== null}
                  &nbsp;· {formatRating(w.rating)}/10{/if}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</Modal>
