<script lang="ts">
  import { invalidate } from "#lib/api/invalidations.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { useImportJob } from "./import-job.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ImportDone from "./ImportDone.svelte";
  import ImportPlanItems from "./ImportPlanItems.svelte";
  import ImportReview from "./ImportReview.svelte";
  import ImportSteps from "./ImportSteps.svelte";
  import { useMatchSearch } from "./match-search.svelte";
  import type {
    ImportMatchDto,
    ImportPlanDto,
    ImportPlanItemDto,
  } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";

  import { labeledOptions } from "#lib/ui/options.js";

  import { analyzeImport, commitImport } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import {
    IMPORT_SOURCE_BRANDS,
    IMPORTS_DEFINITION,
    type AvailableImportSource,
  } from "#lib/constants/import-sources.js";
  import type { AvailableImportSourceDescriptor } from "#lib/types/import-descriptor.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { readImportInput } from "#lib/import/import-file.js";
  import { m } from "#lib/paraglide/messages.js";
  import { Domain } from "@loomkeep/shared/enums";
  import type { Snippet } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import {
    BOOK_STATUS_LABELS,
    BOOK_STATUS_ORDER,
    GAME_STATUS_LABELS,
    GAME_STATUS_ORDER,
    PODCAST_STATUS_LABELS,
    PODCAST_STATUS_ORDER,
  } from "../constants/status-labels";
  import {
    importGroupLabel,
    importJobError,
    importListSubtitle,
    importReportLabel,
    importReportSubtitle,
  } from "./import-presentation";
  import PageHeader from "../ui/PageHeader.svelte";

  // `intro` holds the source-specific export instructions (markup, hence a
  // snippet rather than a config field); everything else comes from `source`.
  // `autoInput`, when set, skips the input step entirely and analyzes it
  // immediately — for an "oauth" source, whose own page already obtained the
  // raw input (an authorization code) via an external consent redirect.
  let {
    source,
    intro,
    autoInput,
  }: { source: AvailableImportSource; intro?: Snippet; autoInput?: string } =
    $props();

  const v2 = isUiV2();

  type Phase = "input" | "analyzing" | "review" | "committing" | "done";
  let phase = $state<Phase>("input");
  // Failure of the *job itself* (reported in its polled payload), as opposed
  // to a failed request — the mutations below carry their own translated
  // error, and `bannerError` shows whichever is live.
  let jobError = $state<string | null>(null);
  let showOverwriteConfirm = $state(false);

  // The raw payload sent as-is to the source: CSV text, a base64 ZIP, or a Steam id.
  let inputValue = $state("");
  let fileName = $state("");
  let fileError = $state<string | null>(null);
  let dragOver = $state(false);

  const descriptor: AvailableImportSourceDescriptor =
    IMPORTS_DEFINITION[source];

  const queryClient = useQueryClient();

  let analyzeJobId = $state<string | null>(null);
  let plan = $state<ImportPlanDto | null>(null);

  // analyzeImport's job leads to "review", commitImport's to "done".
  let pollingNext = $state<"review" | "done">("review");
  const tracked = useImportJob(() => source, {
    onsettled: (settled) => {
      // A commit that failed halfway wrote what came before.
      if (pollingNext === "done") {
        for (const queryKey of invalidate.imported())
          void queryClient.invalidateQueries({ queryKey });
      }
      if (settled.status === "failed") {
        jobError = importJobError(settled);
        phase = pollingNext === "review" ? "input" : "review";
      } else if (pollingNext === "review" && settled.plan) {
        plan = settled.plan;
        initDecisions(settled.plan);
        phase = "review";
      } else {
        phase = "done";
      }
    },
    onerror: (message) => (jobError = message),
  });
  const job = $derived(tracked.job);

  const included = new SvelteSet<string>();
  const statuses = new SvelteMap<string, string>();
  const picked = new SvelteMap<string, ImportMatchDto>();
  let overwrite = $state(false);
  const canOverwrite = !descriptor.addsOnly;

  const matchSearch = useMatchSearch(() => plan);

  // Shows only items still needing a manual match; toggled from the recap bar.
  let filterUnresolved = $state(false);

  // Per-item status options (books, games, podcasts); media derives status server-side.
  const statusOptions = $derived(
    descriptor.domain === Domain.BOOKS
      ? labeledOptions(BOOK_STATUS_LABELS, BOOK_STATUS_ORDER)
      : descriptor.domain === Domain.GAMES
        ? labeledOptions(GAME_STATUS_LABELS, GAME_STATUS_ORDER)
        : descriptor.domain === Domain.PODCASTS
          ? labeledOptions(PODCAST_STATUS_LABELS, PODCAST_STATUS_ORDER)
          : [],
  );

  const isFileInput = $derived(
    descriptor.input.type === "csv" ||
      descriptor.input.type === "xml" ||
      descriptor.input.type === "zip",
  );
  const inputReady = $derived(inputValue.trim().length > 0);
  const selectedCount = $derived(included.size);

  // Live count of items still without a match — decreases as the user resolves
  // them manually, unlike `plan.counts.unresolved` which is frozen at analyze time.
  const unresolvedRemaining = $derived.by(() => {
    if (!plan) return 0;
    let n = 0;
    for (const g of plan.groups) {
      for (const it of g.items) if (!matchOf(it)) n++;
    }
    return n;
  });

  // Titles the catalogue didn't answer for, less those matched by hand since.
  const unanswered = $derived(
    plan
      ? plan.counts.apiErrors -
          plan.groups
            .flatMap((group) => group.items)
            .filter((item) => item.apiError && matchOf(item)).length
      : 0,
  );

  // The V2's review, on the tab of what is left to match when sent there.
  let reviewTab = $state<string>();
  const STEP = {
    input: 0,
    analyzing: 0,
    review: 1,
    committing: 1,
    done: 2,
  } as const;
  /** A few covers of what was just imported. */
  const importedCovers = $derived(
    (plan?.groups ?? [])
      .flatMap((group) => group.items)
      .filter((item) => included.has(item.key))
      .flatMap((item) => matchOf(item)?.coverUrl ?? [])
      .slice(0, 4),
  );

  const plural = (n: number): string =>
    n === 1 ? descriptor.noun.one : descriptor.noun.many;

  const matchOf = (item: ImportPlanItemDto): ImportMatchDto | null =>
    picked.get(item.key) ?? item.match;

  async function handleFiles(files: File[]) {
    fileError = null;
    jobError = null;
    inputValue = "";
    const read = await readImportInput(files, descriptor.input);
    if ("error" in read) {
      fileError = read.error;
      return;
    }
    inputValue = read.value;
    fileName = read.name;
    // Reading a file writes nothing: the V2 doesn't ask before.
    if (v2) analyze();
  }

  function onFile(e: Event) {
    const files = [...((e.currentTarget as HTMLInputElement).files ?? [])];
    if (files.length > 0) void handleFiles(files);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length > 0) void handleFiles(files);
  }

  // Both go through createApiMutation rather than a hand-rolled try/catch:
  // `error` is then a translated string by construction, and a double submit
  // is ignored instead of starting a second job. The *polling* that follows
  // still needs createApiQuery's refetchInterval — see `useImportJob`.
  const analyzeMut = createApiMutation(() => ({
    mutate: () => analyzeImport(source, { input: inputValue }),
    onSuccess: (started) => {
      analyzeJobId = started.id;
      pollingNext = "review";
      tracked.follow(started);
    },
    onError: () => (phase = "input"),
  }));

  function analyze() {
    if (!inputReady) return;
    jobError = null;
    tracked.clear();
    plan = null;
    phase = "analyzing";
    analyzeMut.mutate();
  }

  if (autoInput) {
    inputValue = autoInput;
    analyze();
  }

  /** Pre-select the confidently-resolved items and their default status. */
  function initDecisions(p: ImportPlanDto) {
    included.clear();
    statuses.clear();
    picked.clear();
    for (const g of p.groups) {
      for (const it of g.items) {
        // Pre-check everything that can be imported (has an auto match); the
        // user unchecks what they don't want. Unmatched items stay off — their
        // checkbox is disabled until a manual match is picked — and so do a
        // group the source only suggests.
        if (it.match && !g.unchecked) included.add(it.key);
        if (it.defaultStatus) statuses.set(it.key, it.defaultStatus);
      }
    }
  }

  function toggle(key: string) {
    if (included.has(key)) included.delete(key);
    else included.add(key);
  }

  function setAll(items: ImportPlanItemDto[], on: boolean) {
    for (const it of items) {
      // Only auto-include items that have a match (auto or manual).
      if (on && matchOf(it)) included.add(it.key);
      else if (!on) included.delete(it.key);
    }
  }

  function chooseMatch(key: string, match: ImportMatchDto) {
    picked.set(key, match);
    included.add(key);
    matchSearch.close();
  }

  function commit() {
    if (!analyzeJobId || !plan || selectedCount === 0) return;
    if (canOverwrite && overwrite) {
      showOverwriteConfirm = true;
      return;
    }
    doCommit();
  }

  async function doCommit() {
    showOverwriteConfirm = false;
    if (!analyzeJobId || !plan || selectedCount === 0) return;
    jobError = null;
    phase = "committing";

    const statusesObj: Record<string, string> = {};
    for (const [k, v] of statuses) if (included.has(k)) statusesObj[k] = v;
    const overrides: Record<string, ImportMatchDto> = {};
    for (const [k, m] of picked) if (included.has(k)) overrides[k] = m;

    commitMut.mutate({
      include: [...included],
      statuses: statusesObj,
      overrides: Object.fromEntries(
        Object.entries(overrides).map(([k, m]) => [
          k,
          { source: m.source, sourceId: m.sourceId, type: m.type },
        ]),
      ),
      overwrite: canOverwrite && overwrite,
    });
  }

  const commitMut = createApiMutation(() => ({
    mutate: (body: Parameters<typeof commitImport>[2]) =>
      commitImport(source, analyzeJobId!, body),
    onSuccess: (started) => {
      pollingNext = "done";
      tracked.follow(started);
    },
    onError: () => (phase = "review"),
  }));

  const bannerError = $derived(jobError ?? analyzeMut.error ?? commitMut.error);

  function reset() {
    phase = "input";
    jobError = null;
    analyzeMut.reset();
    commitMut.reset();
    inputValue = "";
    fileName = "";
    fileError = "";
    analyzeJobId = null;
    tracked.clear();
    plan = null;
    included.clear();
    statuses.clear();
    picked.clear();
    overwrite = false;
    matchSearch.close();
    filterUnresolved = false;
    reviewTab = undefined;
  }
</script>

<div class="mx-auto max-w-3xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    brand={IMPORT_SOURCE_BRANDS[source]}
    title={m.import_title({ source: descriptor.label })}
    back="/app/settings/import"
    class={v2 ? "mb-5" : undefined} />

  {#if v2}<ImportSteps current={STEP[phase]} />{/if}

  {#if bannerError}
    <Banner variant="error" class="mb-4">{bannerError}</Banner>
  {/if}

  {#if phase === "input"}
    {#if intro}
      <div
        class="text-dim v2:text-soft v2:max-w-2xl v2:text-base v2:leading-relaxed mb-6 max-w-xl text-sm">
        {@render intro()}
      </div>
    {/if}
    {#if descriptor.guide}
      <a
        href={descriptor.guide}
        target="_blank"
        rel="noopener noreferrer"
        class="link-accent -mt-4 mb-6 flex w-fit items-center gap-1 text-sm">
        {m.import_export_guide_link()}
        <Icon name="external" class="h-3.5 w-3.5" />
      </a>
    {/if}

    {#if isFileInput}
      <label
        class:drop-over={dragOver}
        class="drop-zone v2:rounded-[20px] v2:py-14 v2:duration-180 v2:transition-[background-color,border-color,scale] v2:active:scale-[0.985] flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors {dragOver ||
        inputValue
          ? `border-accent bg-surface-2 v2:border-solid ${dragOver ? 'v2:bg-btn/18 v2:scale-[1.02]' : ''}`
          : 'v2:border-(--surface-2-hover) v2:hover:border-btn v2:hover:bg-btn/6 v2:bg-surface border-border hover:border-accent hover:bg-surface-2'}"
        ondragover={(e) => {
          e.preventDefault();
          dragOver = true;
        }}
        ondragleave={() => (dragOver = false)}
        ondrop={onDrop}>
        <input
          type="file"
          name="file"
          accept={descriptor.input.accept}
          multiple={descriptor.input.multiple}
          class="hidden"
          onchange={onFile} />
        {#if v2}
          <Icon
            name={inputValue ? "archive" : "download"}
            class="drop-icon text-accent mb-2 h-8.5 w-8.5" />
        {/if}
        {#if inputValue}
          <span class="font-semibold">{v2 ? "" : "📦 "}{fileName}</span>
          <span class="timecode text-sm">{m.import_file_change_hint()}</span>
        {:else}
          <!-- A phone has nothing to drop a file from. -->
          <span class="font-semibold [@media(hover:none)]:hidden">
            {descriptor.input.multiple
              ? m.import_files_drop()
              : m.import_file_drop()}
          </span>
          <span class="text-dim text-sm [@media(hover:none)]:hidden">
            {m.import_file_browse()}
          </span>
          <span class="font-semibold [@media(hover:hover)]:hidden">
            {descriptor.input.multiple
              ? m.import_files_choose()
              : m.import_file_choose()}
          </span>
        {/if}
      </label>
      {#if fileError}
        <p class="text-danger mt-3 text-sm">{fileError}</p>
      {/if}
    {:else}
      <input
        type="text"
        name="identifier"
        aria-label={m.common_identifier()}
        enterkeyhint="done"
        placeholder={descriptor.input.placeholder ?? m.common_identifier()}
        value={fileName ? "" : inputValue}
        oninput={(e) => {
          fileName = "";
          inputValue = e.currentTarget.value;
        }}
        onkeydown={(e) => e.key === "Enter" && analyze()}
        class="input w-full" />
      {#if descriptor.input.orZip}
        <label
          class="border-border hover:border-accent hover:bg-surface-2 mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm transition-colors {fileName
            ? 'border-accent bg-surface-2'
            : ''}">
          <input
            type="file"
            name="file"
            accept=".zip"
            class="hidden"
            onchange={onFile} />
          <Icon name="archive" class="text-dim h-4 w-4 shrink-0" />
          {#if fileName}
            <span class="font-semibold">{fileName}</span>
          {:else}
            <span class="text-dim">{descriptor.input.orZip.label}</span>
          {/if}
        </label>
      {/if}
      {#if fileError}
        <p class="text-danger mt-3 text-sm">{fileError}</p>
      {/if}
    {/if}

    <!-- In the V2 a file starts on its own: the button is for what is typed,
         and to try again. -->
    {#if !v2 || !isFileInput || inputReady}
      <div class="mt-5">
        <button
          class="btn btn-primary"
          disabled={!inputReady}
          onclick={analyze}>
          {m.common_analyze()}
        </button>
      </div>
    {/if}
  {:else if phase === "analyzing" || phase === "committing"}
    <section
      class="card v2:border-0 v2:bg-transparent v2:p-0 v2:pt-4 p-5 md:p-6">
      <p class="v2:mb-4 v2:text-lg mb-2 font-semibold">
        {phase === "analyzing" ? m.import_analyzing() : m.import_committing()}
      </p>
      <ProgressBar
        value={tracked.percent}
        label={phase === "analyzing"
          ? m.import_analyzing()
          : m.import_committing()}
        height="h-2.5" />
      {#if job}
        <p class="timecode mt-2 text-sm">
          {job.progress.done}/{job.progress.total}
        </p>
      {/if}
    </section>
  {:else if phase === "review" && plan}
    {#if plan.historyLimit}
      <Banner variant="info" class="mb-4">
        {m.import_history_limit({ count: formatNumber(plan.historyLimit) })}
        <button type="button" class="link-accent ml-1" onclick={reset}>
          {m.import_send_export()}
        </button>
      </Banner>
    {/if}
    {#if unanswered > 0}
      <Banner variant="warning" class="mb-4">
        {unanswered === 1
          ? m.import_unanswered_one()
          : m.import_unanswered_many({ count: formatNumber(unanswered) })}
        <!-- An authorization code only works once: that source starts over
             from its own page. -->
        {#if !autoInput}
          <button type="button" class="link-accent ml-1" onclick={analyze}>
            {m.import_analyze_again()}
          </button>
        {/if}
      </Banner>
    {/if}
    {#if plan.skippedLines}
      <Banner variant="info" class="mb-4">
        {plan.skippedLines === 1
          ? m.import_skipped_line_domain_off()
          : m.import_skipped_lines_domain_off({ count: plan.skippedLines })}
      </Banner>
    {/if}
    {#if plan.groups.length === 0}
      <EmptyState padding="py-12" class="mt-6 mb-24">
        {m.import_export_empty()}
      </EmptyState>
    {:else if v2}
      <div class="mb-24">
        <ImportReview
          {plan}
          {included}
          {statuses}
          {statusOptions}
          {matchOf}
          search={matchSearch}
          ontoggle={toggle}
          onsetall={setAll}
          onchoose={chooseMatch}
          bind:tab={reviewTab} />
      </div>
    {:else if filterUnresolved && unresolvedRemaining === 0}
      <div
        class="border-border text-dim mt-2 mb-24 rounded-xl border border-dashed px-6 py-12 text-center text-sm">
        {m.import_all_matched()}
        <button
          type="button"
          class="link-accent text-sm"
          onclick={() => (filterUnresolved = false)}>
          {m.common_view_all()}
        </button>
      </div>
    {:else}
      <div class="mb-24">
        {#each plan.groups as g, gi (g.id)}
          {@const visibleItems = filterUnresolved
            ? g.items.filter((it) => !matchOf(it))
            : g.items}
          {#if visibleItems.length > 0}
            <!-- The All/None buttons sit over the summary row rather than in
                 it: a summary is itself a control, and can't hold others. -->
            <div class="relative mb-3">
              <details class="card p-4" open={filterUnresolved || gi === 0}>
                <summary
                  class="font-display flex cursor-pointer items-center pr-32 font-bold">
                  <span>
                    {importGroupLabel(g.id)} ({visibleItems.length}{#if filterUnresolved}
                      / {g.items.length}{/if})
                  </span>
                </summary>
                <ImportPlanItems
                  items={visibleItems}
                  {included}
                  {statuses}
                  {statusOptions}
                  {matchOf}
                  search={matchSearch}
                  ontoggle={toggle}
                  onchoose={chooseMatch} />
              </details>
              <span
                class="absolute top-4 right-4 flex gap-2 text-xs font-normal">
                <button class="chip" onclick={() => setAll(visibleItems, true)}>
                  {m.common_all()}
                </button>
                <button
                  class="chip"
                  onclick={() => setAll(visibleItems, false)}>
                  {m.common_none()}
                </button>
              </span>
            </div>
          {/if}
        {/each}
        {#if plan.lists && !filterUnresolved}
          <section class="card mb-3 p-4">
            <h3 class="font-display font-bold">
              {m.import_lists_heading()} ({plan.lists.length})
            </h3>
            <p class="text-dim mt-2 text-sm">{m.import_lists_hint()}</p>
            <ul class="divide-border mt-3 flex flex-col divide-y">
              {#each plan.lists as list, i (i)}
                <li class="flex items-center justify-between gap-3 py-2.5">
                  <span class="truncate text-sm font-semibold">
                    {list.name}
                  </span>
                  <span class="timecode shrink-0 text-xs">
                    {importListSubtitle(list)}
                  </span>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>
    {/if}

    <div
      class="border-border bg-surface v2:rounded-2xl v2:border-transparent v2:bg-surface-2 v2:shadow-black/40 sticky bottom-[calc(var(--bottom-bar-space)+0.75rem)] z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border px-4 py-3 shadow-lg md:bottom-3">
      <p class="flex items-baseline gap-2">
        <span class="font-display text-xl font-extrabold tabular-nums">
          {selectedCount}
        </span>
        <span class="text-dim text-sm">
          {m.import_selected_label({
            noun: plural(selectedCount),
          })}{#if unresolvedRemaining > 0}&nbsp;·
            <button
              type="button"
              class="font-medium underline decoration-dotted underline-offset-2 {filterUnresolved
                ? 'text-accent'
                : 'v2:text-accent text-danger hover:text-fg'}"
              onclick={() => {
                if (v2) reviewTab = "todo";
                else filterUnresolved = !filterUnresolved;
              }}>
              {m.import_unmatched_count({ count: unresolvedRemaining })}
            </button>
          {/if}
        </span>
      </p>
      <div class="v2:max-md:w-full v2:justify-between flex items-center gap-3">
        {#if canOverwrite}
          <label
            class="flex items-center gap-2 text-sm font-medium {v2
              ? overwrite
                ? 'text-danger'
                : 'text-soft'
              : 'border-danger/30 bg-danger/5 text-danger rounded-lg border px-3 py-1.5'}">
            <input
              type="checkbox"
              name="overwrite"
              value="true"
              bind:checked={overwrite}
              class="accent-danger" />
            {m.import_overwrite_data()}
          </label>
        {/if}
        <button
          class="btn btn-primary v2:ml-auto"
          disabled={selectedCount === 0}
          onclick={commit}>
          {descriptor.commitLabel ?? m.common_import_action()}
        </button>
      </div>
    </div>
  {:else if phase === "done" && job?.report && v2}
    <ImportDone
      report={job.report}
      source={descriptor.label}
      covers={importedCovers}
      note={descriptor.doneNote}
      href={DOMAINS[descriptor.domain].href}
      onrestart={reset} />
  {:else if phase === "done" && job?.report}
    {@const r = job.report}
    <section class="card p-5 md:p-6">
      <div class="mb-4 flex items-center gap-3">
        <Icon name="check" class="text-success h-6 w-6" />
        <h2 class="font-display text-lg font-bold">
          {m.import_completed_title()}
        </h2>
        {#if r.overwrite}
          <span
            class="bg-danger/15 text-danger rounded-full px-2.5 py-0.5 text-xs font-semibold">
            {m.import_data_replaced()}
          </span>
        {/if}
      </div>
      <div
        class="grid gap-3"
        style={`grid-template-columns: repeat(${Math.min(r.tiles.length, 3)}, minmax(0, 1fr))`}>
        {#each r.tiles as tile, index (tile.id ?? index)}
          {@const subtitle = importReportSubtitle(tile)}
          <div class="border-border bg-bg rounded-lg border p-4">
            <p class="timecode text-xs uppercase">{importReportLabel(tile)}</p>
            <p class="font-display text-2xl font-bold">
              {formatNumber(tile.value)}
            </p>
            {#if subtitle}<p class="text-dim text-sm">{subtitle}</p>{/if}
          </div>
        {/each}
      </div>
      {#if descriptor.doneNote}
        <p class="text-dim mt-4 text-sm">{descriptor.doneNote}</p>
      {/if}
      <div class="mt-5 flex gap-2">
        <a href={DOMAINS[descriptor.domain].href} class="btn btn-primary">
          {m.library_view_own()}
        </a>
        <button class="btn btn-ghost" onclick={reset}>{m.import_new()}</button>
      </div>
    </section>
  {/if}
</div>

{#if showOverwriteConfirm}
  <ConfirmationModal
    title={m.import_overwrite_title()}
    icon="library"
    message={m.import_overwrite_confirm_message()}
    confirmLabel={m.import_overwrite_confirm()}
    danger
    onConfirm={doCommit}
    onCancel={() => (showOverwriteConfirm = false)} />
{/if}
