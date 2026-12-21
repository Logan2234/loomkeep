<script lang="ts">
  import type {
    BookSummaryDto,
    GameSummaryDto,
    ImportJobDto,
    ImportMatchDto,
    ImportPlanDto,
    ImportPlanItemDto,
    MediaSummaryDto,
    MusicSummaryDto,
  } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";

  import { labeledOptions } from "#lib/ui/options.js";

  import {
    analyzeImport,
    commitImport,
    getImportJob,
    searchBooks,
    searchCatalog,
    searchGames,
  } from "#lib/api/client.js";
  import { searchMusic } from "#lib/api/music.js";
  import { resolveApiError } from "#lib/api/errors.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import {
    IMPORT_SOURCE_BRANDS,
    IMPORTS_DEFINITION,
    type AvailableImportSource,
  } from "#lib/constants/import-sources.js";
  import type { AvailableImportSourceDescriptor } from "#lib/types/import-descriptor.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { readImportFile } from "#lib/import/import-file.js";
  import { m } from "#lib/paraglide/messages.js";
  import { onRealtimeEvent, socket } from "#lib/realtime/socket.js";
  import { Domain } from "@loomkeep/shared/enums";
  import { type ImportProgressEvent } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { Snippet } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import {
    BOOK_STATUS_LABELS,
    BOOK_STATUS_ORDER,
    GAME_STATUS_LABELS,
    GAME_STATUS_ORDER,
  } from "../constants/status-labels";
  import {
    importGroupLabel,
    importItemSubtitle,
    importItemTitle,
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
  let job = $state<ImportJobDto | null>(null);
  let plan = $state<ImportPlanDto | null>(null);

  // The job currently being polled, and which phase its completion leads
  // to — analyzeImport's job leads to "review", commitImport's to "done".
  // A key change (a new job id) is a fresh query, so switching targets
  // between the two never carries over stale polling state.
  let pollingJobId = $state<string | null>(null);
  let pollingNext = $state<"review" | "done">("review");

  // Drives job polling purely through its onSuccess/onError side effects —
  // phase/job/error are the single source of truth the template reads,
  // not this object.
  const _jobQuery = createApiQuery(() => ({
    key: keys.import.job(source, pollingJobId ?? ""),
    fetch: () => getImportJob(pollingJobId!),
    enabled: !!pollingJobId,
    onSuccess: (j) => {
      job = j;
      if (j.status === "running") return;
      if (j.status === "failed") {
        jobError = importJobError(j);
        phase = pollingNext === "review" ? "input" : "review";
      } else if (pollingNext === "review" && j.plan) {
        plan = j.plan;
        initDecisions(j.plan);
        phase = "review";
      } else {
        phase = "done";
      }
    },
    onError: (err) => {
      jobError = resolveApiError(err);
    },
  }));

  // Merge running progress into the cache; once the job settles, the plan/report
  // only exist server-side, so the completion event triggers a real refetch
  // instead of guessing at the shape.
  $effect(() => {
    if (!pollingJobId) return;
    const jobId = pollingJobId;
    const jobKey = keys.import.job(source, jobId);

    const apply = (payload: ImportProgressEvent) => {
      if (payload.jobId !== jobId) return;
      if (payload.status !== "running") {
        void queryClient.invalidateQueries({ queryKey: jobKey });
        return;
      }
      queryClient.setQueryData<ImportJobDto>(jobKey, (old) =>
        old
          ? { ...old, progress: { done: payload.done, total: payload.total } }
          : old,
      );
    };
    const offEvent = onRealtimeEvent("import-progress", apply);

    // A dropped connection could have swallowed a tick or the final
    // completion event — reconnecting re-fetches the authoritative state.
    const refetchOnReconnect = () =>
      void queryClient.invalidateQueries({ queryKey: jobKey });
    socket.on("connect", refetchOnReconnect);

    return () => {
      offEvent();
      socket.off("connect", refetchOnReconnect);
    };
  });

  const included = new SvelteSet<string>();
  const statuses = new SvelteMap<string, string>();
  const picked = new SvelteMap<string, ImportMatchDto>();
  let overwrite = $state(false);
  // Steam resyncs its own counters; a CSV spans every domain, too wide to wipe;
  // a listening history only adds listens.
  const canOverwrite = $derived(
    source !== "steam" && source !== "csv" && source !== "listenbrainz",
  );

  let searchKey = $state<string | null>(null);
  let searchQuery = $state("");
  // What was last submitted: the query's key, so a slow answer to an
  // earlier search can't replace the latest one.
  let submittedQuery = $state("");

  // Shows only items still needing a manual match; toggled from the recap bar.
  let filterUnresolved = $state(false);

  // Per-item status options (books/games); media derives status server-side.
  const statusOptions = $derived(
    descriptor.domain === Domain.BOOKS
      ? labeledOptions(BOOK_STATUS_LABELS, BOOK_STATUS_ORDER)
      : descriptor.domain === Domain.GAMES
        ? labeledOptions(GAME_STATUS_LABELS, GAME_STATUS_ORDER)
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

  const progressPct = $derived.by(() => {
    if (!job || job.progress.total === 0) return 0;
    return Math.round((job.progress.done / job.progress.total) * 100);
  });

  const plural = (n: number): string =>
    n === 1 ? descriptor.noun.one : descriptor.noun.many;

  const matchOf = (item: ImportPlanItemDto): ImportMatchDto | null =>
    picked.get(item.key) ?? item.match;

  function readBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const comma = result.indexOf(",");
        resolve(comma === -1 ? result : result.slice(comma + 1));
      };
      reader.onerror = () => reject(reader.error ?? new Error("read error"));
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(files: File[]) {
    if (!descriptor.input.multiple) return handleFile(files[0]);
    fileError = null;
    jobError = null;
    inputValue = "";
    const read = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        text: await readImportFile(file, descriptor.input.textEncoding),
      })),
    );
    inputValue = JSON.stringify(read);
    fileName = files.map((file) => file.name).join(", ");
  }

  async function handleFile(file: File) {
    fileError = null;
    jobError = null;
    inputValue = "";
    if (descriptor.input.type === "zip" || descriptor.input.orZip) {
      if (!file.name.toLowerCase().endsWith(".zip")) {
        fileError = m.import_zip_required();
        return;
      }
      const b64 = await readBase64(file);
      // A real ZIP starts with PK\x03\x04 → base64 "UEsD".
      if (!b64.startsWith("UEsD")) {
        fileError = m.import_zip_invalid();
        return;
      }
      inputValue = b64;
    } else {
      inputValue = await readImportFile(file, descriptor.input.textEncoding);
    }
    fileName = file.name;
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
  // still needs createApiQuery's refetchInterval — see `_jobQuery`.
  const analyzeMut = createApiMutation(() => ({
    mutate: () => analyzeImport(source, { input: inputValue }),
    onSuccess: (started) => {
      analyzeJobId = started.id;
      job = started;
      pollingNext = "review";
      pollingJobId = started.id;
    },
    onError: () => (phase = "input"),
  }));

  function analyze() {
    if (!inputReady) return;
    jobError = null;
    job = null;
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

  function openSearch(item: ImportPlanItemDto) {
    searchKey = searchKey === item.key ? null : item.key;
    searchQuery =
      matchOf(item)?.title ??
      (item.context?.kind === "game" && item.context.unknownTitle
        ? ""
        : item.sourceTitle);
    submittedQuery = "";
  }

  const mediaToMatch = (m: MediaSummaryDto): ImportMatchDto => ({
    source: m.source,
    sourceId: m.sourceId,
    type: m.type,
    title: m.title,
    year: m.year,
    coverUrl: m.coverUrl,
  });

  const bookToMatch = (b: BookSummaryDto): ImportMatchDto => ({
    source: b.source,
    sourceId: b.sourceId,
    title: b.title,
    year: b.year,
    coverUrl: b.coverUrl,
  });

  const gameToMatch = (g: GameSummaryDto): ImportMatchDto => ({
    source: g.source,
    sourceId: g.sourceId,
    title: g.title,
    year: g.year,
    coverUrl: g.coverUrl,
  });

  const albumToMatch = (a: MusicSummaryDto): ImportMatchDto => ({
    source: a.source,
    sourceId: a.sourceId,
    title: a.title,
    year: a.year,
    coverUrl: a.coverUrl,
  });

  // A file mixing domains (the CSV) names each item's own catalogue.
  const searchedItem = $derived(
    plan?.groups.flatMap((g) => g.items).find((it) => it.key === searchKey),
  );

  const matchSearch = createApiQuery(() => {
    const q = submittedQuery.trim();
    const domain =
      searchedItem?.searchDomain ?? plan?.searchDomain ?? Domain.MEDIA;
    const mediaType = searchedItem?.searchDomain
      ? searchedItem.searchMediaType
      : plan?.searchMediaType;
    return {
      key: keys.import.matchSearch(domain, mediaType ?? null, q),
      fetch: async (): Promise<ImportMatchDto[]> => {
        if (domain === Domain.BOOKS) {
          return (await searchBooks(q)).results.map(bookToMatch);
        }
        if (domain === Domain.GAMES) {
          return (await searchGames(q)).results.map(gameToMatch);
        }
        if (domain === Domain.MUSIC) {
          return (await searchMusic(q)).results.map(albumToMatch);
        }
        return (await searchCatalog(q, mediaType)).items.map(mediaToMatch);
      },
      enabled: searchKey !== null && q !== "",
    };
  });
  const searching = $derived(
    submittedQuery.trim() !== "" && matchSearch.loading,
  );
  const searchResults = $derived(
    submittedQuery.trim() === "" ? [] : (matchSearch.data ?? []),
  );

  function runSearch() {
    submittedQuery = searchQuery;
  }

  function chooseMatch(key: string, match: ImportMatchDto) {
    picked.set(key, match);
    included.add(key);
    searchKey = null;
    searchQuery = "";
    submittedQuery = "";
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
      job = started;
      pollingNext = "done";
      pollingJobId = started.id;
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
    job = null;
    plan = null;
    included.clear();
    statuses.clear();
    picked.clear();
    overwrite = false;
    searchKey = null;
    searchQuery = "";
    submittedQuery = "";
    filterUnresolved = false;
  }
</script>

<div class="mx-auto max-w-3xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    brand={IMPORT_SOURCE_BRANDS[source]}
    title={m.import_title({ source: descriptor.label })}
    back="/app/settings/import" />

  {#if bannerError}
    <Banner variant="error" class="mb-4">{bannerError}</Banner>
  {/if}

  {#if phase === "input"}
    {#if intro}
      <div class="text-dim mb-6 max-w-xl text-sm">{@render intro()}</div>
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
        class="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors {dragOver ||
        inputValue
          ? 'border-accent bg-surface-2'
          : 'border-border hover:border-accent hover:bg-surface-2'}"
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
        {#if inputValue}
          <span class="font-semibold">📦 {fileName}</span>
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

    <div class="mt-5">
      <button class="btn btn-primary" disabled={!inputReady} onclick={analyze}>
        {m.common_analyze()}
      </button>
    </div>
  {:else if phase === "analyzing" || phase === "committing"}
    <section class="card p-5 md:p-6">
      <p class="mb-2 font-semibold">
        {phase === "analyzing" ? m.import_analyzing() : m.import_committing()}
      </p>
      <ProgressBar
        value={progressPct}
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
                {@render groupBody(visibleItems)}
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
      class="border-border bg-surface sticky bottom-[calc(var(--bottom-bar-space)+0.75rem)] z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border px-4 py-3 shadow-lg md:bottom-3">
      <p class="flex items-baseline gap-2">
        <span class="font-display text-xl font-extrabold tabular-nums">
          {selectedCount}
        </span>
        <span class="text-dim text-sm">
          {m.import_selected_label({
            noun: plural(selectedCount),
          })}{#if unresolvedRemaining > 0}
            ·
            <button
              type="button"
              class="font-medium underline decoration-dotted underline-offset-2 {filterUnresolved
                ? 'text-accent'
                : 'text-danger hover:text-fg'}"
              onclick={() => (filterUnresolved = !filterUnresolved)}>
              {m.import_unmatched_count({ count: unresolvedRemaining })}
            </button>
          {/if}
        </span>
      </p>
      <div class="flex items-center gap-3">
        {#if canOverwrite}
          <label
            class="border-danger/30 bg-danger/5 text-danger flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium">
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
          class="btn btn-primary"
          disabled={selectedCount === 0}
          onclick={commit}>
          {source === "steam"
            ? m.import_steam_sync_action()
            : m.common_import_action()}
        </button>
      </div>
    </div>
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
      {#if source === "steam"}
        <p class="text-dim mt-4 text-sm">{m.import_steam_no_sessions()}</p>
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
    message={m.import_overwrite_confirm_message()}
    confirmLabel={m.import_overwrite_confirm()}
    danger
    onConfirm={doCommit}
    onCancel={() => (showOverwriteConfirm = false)} />
{/if}

{#snippet groupBody(items: ImportPlanItemDto[])}
  <ul class="divide-border mt-3 flex flex-col divide-y">
    {#each items as item, i (i)}
      {@const match = matchOf(item)}
      {@const sourceTitle = importItemTitle(item)}
      {@const subtitle = importItemSubtitle(item)}
      {@const on = included.has(item.key)}
      <li class="flex flex-col gap-2 py-2.5">
        <div class="flex items-center gap-3">
          <input
            type="checkbox"
            name="itemKeys"
            value={item.key}
            aria-label={match?.title ?? sourceTitle}
            class="accent-accent h-4 w-4 shrink-0"
            checked={on}
            disabled={!match}
            onchange={() => toggle(item.key)} />
          <div class="bg-surface-2 h-12 w-9 shrink-0 overflow-hidden rounded">
            {#if match?.coverUrl}
              <img
                src={match.coverUrl}
                alt=""
                loading="lazy"
                class="h-full w-full object-cover"
                decoding="async" />
            {/if}
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold">
              {match?.title ?? sourceTitle}
            </p>
            <p class="timecode truncate text-xs">
              {#if match && match.title !== sourceTitle}
                {sourceTitle} ·
              {/if}
              {#if subtitle}{subtitle}{/if}
              {#if item.alreadyInLibrary}
                · <span class="text-dim">{m.import_already_tracked()}</span>
              {/if}
            </p>
          </div>
          {#if match}
            <button class="chip text-xs" onclick={() => openSearch(item)}>
              {m.common_change()}
            </button>
          {:else}
            <button
              class="chip text-danger text-xs"
              onclick={() => openSearch(item)}>
              {m.import_match()}
            </button>
          {/if}
          {#if statusOptions.length > 0}
            <Combobox
              label={m.common_status()}
              name="status"
              options={statusOptions}
              values={[statuses.get(item.key) ?? statusOptions[0].value]}
              disabled={!on}
              onChange={(v) =>
                statuses.set(item.key, v[0] ?? statusOptions[0].value)} />
          {/if}
        </div>

        {#if searchKey === item.key}
          <div class="border-border bg-bg rounded-lg border p-3">
            <form
              onsubmit={(e) => {
                e.preventDefault();
                runSearch();
              }}
              class="mb-2 flex gap-2">
              <input
                type="text"
                name="matchQuery"
                aria-label={m.import_match_search()}
                enterkeyhint="search"
                class="input flex-1"
                placeholder={m.import_match_search()}
                bind:value={searchQuery} />
              <button class="btn btn-primary" disabled={searching}>
                {searching ? "…" : m.common_search_action()}
              </button>
            </form>
            {#if matchSearch.error}
              <p role="alert" class="text-danger text-xs">
                {matchSearch.error}
              </p>
            {:else if searchResults.length > 0}
              <ul class="flex max-h-56 flex-col gap-1 overflow-y-auto">
                {#each searchResults as r (`${r.source}:${r.sourceId}`)}
                  <li>
                    <button
                      class="hover:bg-surface-2 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
                      onclick={() => chooseMatch(item.key, r)}>
                      <div class="h-10 w-7 shrink-0 overflow-hidden rounded">
                        <Poster src={r.coverUrl} title={r.title} alt="" />
                      </div>
                      <span class="min-w-0 flex-1 truncate">
                        {r.title}
                        {#if r.year}<span class="text-dim">
                            · {r.year}
                          </span>{/if}
                      </span>
                      {#if r.type}<span class="timecode text-xs">
                          {r.type === "MOVIE"
                            ? m.media_movie()
                            : r.type === "SERIES"
                              ? m.media_series()
                              : m.media_anime_label()}
                        </span>{/if}
                    </button>
                  </li>
                {/each}
              </ul>
            {:else if !searching}
              <p class="timecode text-xs">
                {m.import_match_search_hint()}
              </p>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}
