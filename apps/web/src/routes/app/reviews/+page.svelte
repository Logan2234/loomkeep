<script lang="ts">
  import { TAG_V2 } from "#lib/ui/tone.js";
  import type { MyReviewDto } from "#lib/api/generated/contracts.js";
  import Poster from "#lib/work/Poster.svelte";
  import { REVIEW_TARGET_LABEL } from "#lib/constants/review-targets.js";

  import { DOMAINS } from "#lib/constants/domains.js";

  import { type SelectOption } from "#lib/types/select-option.js";

  import {
    batchDeleteReviews,
    batchSetReviewVisibility,
    getMyReviews,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import LibrarySearchField from "#lib/library/LibrarySearchField.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import ReviewFormModal from "#lib/reviews/ReviewFormModal.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import {
    isDomainEnabled,
    orderedDomains,
    targetDomain,
  } from "#lib/work/domain-availability.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
    formatRating,
  } from "#lib/ui/format.js";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { seasonEpisodeLabel } from "#lib/reviews/review-target-label.js";
  import {
    type WorkTargetType,
    type ReviewVisibility,
    type Domain,
  } from "@loomkeep/shared/enums";
  import { REVIEW_TARGET_DOMAIN } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import RatingSpread from "./components/RatingSpread.svelte";
  import ReviewRow from "./components/ReviewRow.svelte";
  import { flip } from "svelte/animate";
  import { SvelteSet } from "svelte/reactivity";
  import { fade, fly, slide } from "svelte/transition";

  type Group = "all" | Lowercase<Domain>;
  type Sort = "recent" | "best";

  // Seasons and episodes sit with the films and series they belong to.
  const groupOf = (target: WorkTargetType) =>
    REVIEW_TARGET_DOMAIN[target].toLowerCase();

  const reduced = prefersReducedMotion();

  const reviewsQuery = createApiQuery(() => ({
    key: keys.profile.myReviews(),
    fetch: getMyReviews,
  }));
  const reviews = $derived(reviewsQuery.data ?? []);
  const loading = $derived(reviewsQuery.loading);

  let search = $state("");
  let group = $state<Group>("all");
  let sort = $state<Sort>("recent");

  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  const groupOptions = $derived([
    {
      value: "all" as const,
      label: m.common_all(),
      icon: undefined,
      disabled: false,
      disabledReason: undefined,
    },
    ...orderedDomains(auth.user?.domainOrder)
      .filter(
        (domain) =>
          isDomainEnabled(domain) ||
          reviews.some((review) => targetDomain(review.targetType) === domain),
      )
      .map((domain) => ({
        value: domain.toLowerCase() as Group,
        label: DOMAINS[domain].label,
        icon: DOMAINS[domain].icon,
        disabled: DOMAINS[domain].comingSoon,
        disabledReason: DOMAINS[domain].comingSoon
          ? m.common_coming_soon()
          : undefined,
      })),
  ]);

  const SORT_OPTIONS: SelectOption<Sort>[] = [
    { value: "recent", label: m.reviews_sort_recent() },
    { value: "best", label: m.reviews_sort_best() },
  ];

  // Hidden while their deletion's undo toast shows.
  const removedReviews = new SvelteSet<string>();
  const targetKey = (review: { targetType: string; targetId: string }) =>
    `${review.targetType}:${review.targetId}`;
  const inGroup = $derived(
    reviews.filter(
      (review) =>
        !removedReviews.has(targetKey(review)) &&
        (group === "all" || groupOf(review.targetType) === group),
    ),
  );
  // The bar picked in the V2's spread of ratings.
  let rating = $state<number | null>(null);
  const shown = $derived(
    inGroup
      .filter(
        (review) =>
          (rating === null || review.rating === rating) &&
          normalize(review.target?.title ?? "").includes(normalize(search)),
      )
      .sort((a, b) =>
        sort === "best" && b.rating !== a.rating
          ? b.rating - a.rating
          : b.createdAt.localeCompare(a.createdAt),
      ),
  );

  const stats = $derived.by(() => {
    if (reviews.length === 0) return null;
    const average =
      reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
    return {
      count: reviews.length,
      average: formatNumber(average, { maximumFractionDigits: 1 }),
      public: reviews.filter((review) => review.visibility === "PUBLIC").length,
    };
  });

  const subtitle = $derived(
    stats
      ? [
          stats.count === 1
            ? m.reviews_count_one({ count: stats.count })
            : m.reviews_count_other({ count: stats.count }),
          m.reviews_page_average({ average: stats.average }),
          ...(appConfig.socialEnabled
            ? [m.reviews_page_public({ count: stats.public })]
            : []),
        ].join(" · ")
      : m.reviews_page_subtitle(),
  );

  // Bulk selection (review ids), entered through the "Select" button.
  let selecting = $state(false);
  let selected = $state<string[]>([]);

  function toggleSelecting() {
    selecting = !selecting;
    selected = [];
  }

  function toggleSelected(id: string) {
    selected = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : [...selected, id];
  }

  function clearSelection() {
    selected = [];
  }

  const batchDeleteMut = createApiMutation(() => ({
    mutate: ({ ids }: { ids: string[]; targets: string[] }) =>
      batchDeleteReviews(ids),
    onError: (_err: unknown, { targets }: { targets: string[] }) => {
      for (const target of targets) removedReviews.delete(target);
    },
    invalidates: invalidate.myReviews(),
    errorToast: true,
  }));

  function deleteSelection() {
    const ids = [...selected];
    const targets = reviews
      .filter((review) => ids.includes(review.id))
      .map(targetKey);
    deferUndoable({
      message:
        ids.length === 1
          ? m.reviews_batch_deleted_one({ count: ids.length })
          : m.reviews_batch_deleted_other({ count: ids.length }),
      hide: () => {
        for (const target of targets) removedReviews.add(target);
        clearSelection();
      },
      restore: () => {
        for (const target of targets) removedReviews.delete(target);
      },
      commit: () => batchDeleteMut.mutate({ ids, targets }),
    });
  }

  const batchVisibilityMut = createApiMutation(() => ({
    mutate: (visibility: ReviewVisibility) =>
      batchSetReviewVisibility(selected, visibility),
    invalidates: invalidate.myReviews(),
    onSuccess: clearSelection,
  }));

  const batchBusy = $derived(
    batchDeleteMut.loading || batchVisibilityMut.loading,
  );

  function metaLine(review: MyReviewDto): string {
    return [
      seasonEpisodeLabel(review) ?? REVIEW_TARGET_LABEL[review.targetType],
      formatDate(review.createdAt, DATE_MEDIUM_OPTIONS),
      ...(appConfig.socialEnabled
        ? [
            review.visibility === "PUBLIC"
              ? m.common_public()
              : m.common_friends(),
          ]
        : []),
    ].join(" · ");
  }

  const v2 = isUiV2();
  let editing = $state<MyReviewDto | null>(null);

  // ReviewFormModal isn't itself migrated yet — it saves/deletes directly,
  // so this list's cache needs an explicit nudge to pick the change up.
  const queryClient = useQueryClient();
  function handleReviewChanged() {
    void queryClient.invalidateQueries({ queryKey: keys.profile.myReviews() });
  }
</script>

{#snippet stat(value: string, label: string)}
  <div class="figure-tile flex flex-col-reverse justify-end">
    <dt class="text-dim text-sm">{label}</dt>
    <dd class="font-display text-3xl leading-tight font-extrabold">{value}</dd>
  </div>
{/snippet}

{#snippet domainPills()}
  <div
    class="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-1 py-1 md:mx-0 md:-ml-3 md:flex-wrap md:px-0"
    role="group"
    aria-label={m.reviews_filter_domain()}>
    {#each groupOptions as option (option.value)}
      <button
        type="button"
        class="chip inline-flex shrink-0 items-center gap-1.5 {group ===
        option.value
          ? 'chip-on'
          : ''}"
        aria-pressed={group === option.value}
        disabled={option.disabled}
        title={option.disabledReason}
        onclick={() => {
          group = option.value;
          rating = null;
        }}>
        {#if option.icon}<Icon name={option.icon} class="h-4.5 w-4.5" />{/if}
        {option.icon ? option.label : m.search_tab_all()}
      </button>
    {/each}
  </div>
{/snippet}

<div class="v2:max-w-4xl v2:px-5 mx-auto max-w-3xl px-4 py-6 pb-28 md:py-8">
  <PageHeader
    icon="star"
    back="/app/profile"
    backInHistory
    title={m.profile_reviews_title()}
    subtitle={v2 ? undefined : subtitle} />

  {#if v2 && stats}
    <div
      class="-mt-2 mb-8 flex flex-col gap-7 md:mb-10 md:flex-row md:items-end md:justify-between md:gap-12">
      <dl class="grid grid-cols-3 gap-3 md:flex">
        {@render stat(formatNumber(stats.count), m.reviews_stat_count())}
        {@render stat(stats.average, m.reviews_stat_average())}
        {#if appConfig.socialEnabled}
          {@render stat(formatNumber(stats.public), m.reviews_stat_public())}
        {/if}
      </dl>
      <div class="md:mr-14 md:w-95">
        <RatingSpread
          ratings={inGroup.map((review) => review.rating)}
          picked={rating}
          onPick={(next) => (rating = next)} />
      </div>
    </div>
  {/if}

  {#if groupOptions.length > 1 && !v2}
    <Tabs
      class="mb-4"
      label={m.reviews_filter_domain()}
      tabs={groupOptions}
      current={group}
      onSelect={(next) => (group = next)} />
  {/if}

  {#if loading}
    <div class="space-y-3">
      {#each Array(4) as _, i (i)}
        <div class="card flex items-center gap-4 p-4">
          <div class="skeleton h-24 w-16 rounded"></div>
          <div class="flex-1 space-y-2">
            <div class="skeleton h-4 w-48 rounded"></div>
            <div class="skeleton h-3 w-24 rounded"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if reviews.length === 0}
    <EmptyState art="star" title={m.reviews_empty()}>
      <p class="text-sm">{m.reviews_empty_hint()}</p>
    </EmptyState>
  {:else if v2}
    {#if groupOptions.length > 1 && layout.compact}
      {@render domainPills()}
    {/if}
    <div class="mt-1 mb-2 flex flex-wrap items-center gap-x-4 gap-y-3 md:mt-0">
      {#if groupOptions.length > 1 && !layout.compact}
        {@render domainPills()}
      {/if}
      <div
        class="flex min-w-0 flex-1 items-center gap-3 md:min-w-80 md:justify-end">
        <LibrarySearchField
          value={search}
          oninput={(next) => (search = next)}
          placeholder={m.reviews_search()}
          shortcut={false} />
        <span class="text-dim text-sm">
          <Combobox
            inline
            label={m.reviews_sort_label()}
            options={SORT_OPTIONS}
            values={[sort]}
            onChange={([next]) => (sort = (next as Sort) ?? sort)} />
        </span>
        <button
          type="button"
          class="btn-icon h-10 w-10 shrink-0 {selecting
            ? 'bg-surface-2 text-fg'
            : ''}"
          aria-pressed={selecting}
          aria-label={selecting
            ? m.reviews_selection_done()
            : m.library_select_start()}
          title={selecting
            ? m.reviews_selection_done()
            : m.library_select_start()}
          onclick={toggleSelecting}>
          <Icon name="circle-check" class="h-5 w-5" />
        </button>
      </div>
    </div>

    {#if shown.length === 0}
      <p
        class="text-dim py-10 text-center"
        in:fade={{ duration: reduced ? 0 : 160 }}>
        {m.reviews_no_match()}
      </p>
    {/if}

    <ul>
      {#each shown as review (review.id)}
        <li animate:flip={{ duration: reduced ? 0 : 240 }}>
          <ReviewRow
            {review}
            {selecting}
            selected={selected.includes(review.id)}
            onToggle={() => toggleSelected(review.id)}
            onEdit={() => (editing = review)} />
        </li>
      {/each}
    </ul>
  {:else}
    <div class="mb-4 flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-0 flex-1 basis-56">
          <Icon
            name="search"
            class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
          <input
            type="search"
            class="input pl-9"
            enterkeyhint="search"
            placeholder={m.reviews_search()}
            aria-label={m.reviews_search()}
            bind:value={search} />
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-sm shrink-0"
          aria-pressed={selecting}
          onclick={toggleSelecting}>
          {selecting ? m.reviews_selection_done() : m.common_select()}
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <SegmentedControl
          class="ml-auto"
          label={m.reviews_sort_label()}
          options={SORT_OPTIONS}
          value={sort}
          onChange={(next) => (sort = next)} />
      </div>
    </div>

    {#if shown.length === 0}
      <p
        class="text-dim py-6 text-sm"
        in:fade={{ duration: reduced ? 0 : 160 }}>
        {m.reviews_no_match()}
      </p>
    {/if}

    <ul class="space-y-3">
      {#each shown as review (review.id)}
        {@const isSelected = selected.includes(review.id)}
        {@const domain = targetDomain(review.targetType)}
        {@const off = !isDomainEnabled(domain)}
        {@const href = off ? null : review.target?.href}
        <!-- Still listed (and editable) when its domain is off, but its page
             can't open: a warning stands in for the link. -->
        <li
          class="card flex items-start gap-4 p-4 transition-colors {isSelected
            ? 'border-accent bg-accent/5'
            : ''}"
          animate:flip={{ duration: reduced ? 0 : 240 }}>
          {#if selecting}
            <div
              class="flex self-center"
              transition:slide={{ axis: "x", duration: reduced ? 0 : 180 }}>
              <input
                type="checkbox"
                name="selectedReviews"
                value={review.id}
                class="accent-accent h-4 w-4 shrink-0"
                aria-label={m.reviews_select()}
                checked={isSelected}
                onchange={() => toggleSelected(review.id)} />
            </div>
          {/if}

          <svelte:element
            this={href ? "a" : "div"}
            href={href ?? undefined}
            class="flex min-w-0 flex-1 items-start gap-4 {href ? 'group' : ''}">
            <Poster
              src={review.target?.imageUrl}
              title={review.target?.title ?? m.common_work()}
              alt=""
              caption={false}
              containerClass="h-24 w-16 shrink-0"
              class="h-24 w-16 shrink-0 rounded object-cover {off
                ? 'opacity-70'
                : ''}">
              {#snippet fallback()}
                <div
                  class="bg-surface-2 text-dim flex h-24 w-16 shrink-0 items-center justify-center rounded font-mono text-xs {off
                    ? 'opacity-70'
                    : ''}">
                  {REVIEW_TARGET_LABEL[review.targetType]?.[0] ?? "?"}
                </div>
              {/snippet}
            </Poster>

            <div class="min-w-0 flex-1">
              <p class="timecode text-micro tracking-wide uppercase">
                {metaLine(review)}
              </p>
              <div class="mt-0.5 flex items-center gap-1">
                <p
                  class="font-display min-w-0 truncate text-lg leading-tight font-bold {href
                    ? 'group-hover:text-accent transition-colors'
                    : ''}">
                  {review.target?.title ?? m.common_work()}
                </p>
                {#if off}
                  <DomainOffMark {domain} class="-my-1.5 shrink-0" />
                {/if}
              </div>
              {#if review.spoilerTag}
                <span
                  class="text-warning bg-warning/12 mt-1 inline-flex rounded-full px-2 text-[0.6rem] font-bold tracking-wide uppercase {TAG_V2}">
                  {m.reviews_spoiler_tag()}
                </span>
              {/if}
              {#if review.text}
                <p class="mt-1.5 line-clamp-3 text-sm leading-relaxed">
                  « {review.text} »
                </p>
              {:else}
                <p class="text-dim mt-1.5 text-sm">{m.reviews_no_text()}</p>
              {/if}
            </div>
          </svelte:element>

          <div class="flex shrink-0 flex-col items-end gap-2">
            <span
              class="bg-accent/15 text-accent rounded-md px-2.5 py-1 font-mono text-lg font-bold tabular-nums">
              {formatRating(review.rating)}<span class="text-accent/60 text-xs">
                /10
              </span>
            </span>
            <button
              class="btn-text"
              aria-label={m.reviews_edit()}
              onclick={() => (editing = review)}>
              <Icon name="edit" class="h-3.5 w-3.5" />
              {m.common_edit()}
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if selected.length > 0}
  <div
    class="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-bar-space)+0.5rem)] z-30 flex justify-center px-4 md:bottom-6"
    transition:fly={{ y: reduced ? 0 : 24, duration: reduced ? 0 : 220 }}>
    <div
      class="border-border bg-surface pointer-events-auto flex w-full max-w-2xl flex-wrap items-center gap-2 rounded-xl border px-4 py-2.5 shadow-2xl"
      role="region"
      aria-label={m.reviews_selection_count({ count: selected.length })}>
      <span class="font-semibold">
        {m.reviews_selection_count({ count: selected.length })}
      </span>
      <span class="flex-1"></span>
      {#if appConfig.socialEnabled}
        <span class="timecode text-xs">{m.reviews_scope()}</span>
        <button
          class="btn btn-ghost btn-sm"
          disabled={batchBusy}
          onclick={() => batchVisibilityMut.mutate("FRIENDS")}>
          <Icon name="users" class="h-3.5 w-3.5" />
          {m.common_friends()}
        </button>
        <button
          class="btn btn-ghost btn-sm"
          disabled={batchBusy}
          onclick={() => batchVisibilityMut.mutate("PUBLIC")}>
          <Icon name="globe" class="h-3.5 w-3.5" />
          {m.common_public()}
        </button>
      {/if}
      <button
        class="btn btn-ghost btn-sm hover:border-danger hover:text-danger"
        disabled={batchBusy}
        onclick={deleteSelection}>
        <Icon name="trash" class="h-3.5 w-3.5" />
        {m.common_delete()}
      </button>
      <button class="btn-text" onclick={clearSelection}>
        {m.common_cancel()}
      </button>
    </div>
  </div>
{/if}

{#if editing}
  <ReviewFormModal
    title={editing.target?.title ?? m.reviews_edit()}
    meta={seasonEpisodeLabel(editing) ??
      REVIEW_TARGET_LABEL[editing.targetType]}
    imageUrl={editing.target?.imageUrl ?? null}
    targetType={editing.targetType}
    targetId={editing.targetId}
    review={editing}
    onClose={() => (editing = null)}
    onSaved={handleReviewChanged}
    onDeleted={(target) => removedReviews.add(targetKey(target))}
    onRestored={(target) => removedReviews.delete(targetKey(target))} />
{/if}
