<script lang="ts">
  import {
    deleteBookEntry,
    getBookDetail,
    getBookEditions,
    getBookSaga,
    getStoredBookDetail,
    updateBookEntry,
    upsertBookEntry,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import PageError from "#lib/ui/PageError.svelte";
  import { landing } from "#lib/share/shared-poster.svelte.js";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import { page } from "$app/state";
  import BookPage from "./components/BookPage.svelte";

  import { bookWork } from "#lib/chat/work-search.js";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";

  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { compareText } from "#lib/ui/format.js";

  // Open Library is the only book source today; the web route carries just
  // the work id (e.g. "OL893414W").
  const SOURCE = "open_library";

  let lightboxOpen = $state(false);
  // Manually picked edition (an OLID from `editionsQuery`); undefined = the
  // interface-language auto-pick. Local to this page view — not persisted.
  let selectedEdition = $state<string | undefined>(undefined);

  const id = $derived(page.params.id ?? "");
  const detailKey = $derived(keys.books.detail(SOURCE, id, selectedEdition));

  const bookQuery = createApiQuery(() => ({
    key: detailKey,
    fetch: () => getBookDetail(SOURCE, id, selectedEdition),
    enabled: !!id,
  }));
  // A book the instance already stores shows at once, from that row, while
  // the full detail (Open Library, several calls) completes it.
  const storedQuery = createApiQuery(() => ({
    key: keys.books.stored(SOURCE, id),
    fetch: () => getStoredBookDetail(SOURCE, id),
    enabled: !!id && !selectedEdition,
  }));
  const detail = $derived(
    bookQuery.data ??
      (selectedEdition ? undefined : (storedQuery.data ?? undefined)),
  );
  // 18+ titles never become a card: the friend may not allow them.
  const work = $derived(detail ? bookWork(detail) : null);
  let sharing = $state(false);
  const error = $derived(bookQuery.error);

  // The interface-language auto-pick's own language, captured once and kept
  // stable across manual selections — `detail.language` changes to whatever
  // edition is currently shown, so it can't be read directly for the
  // "Automatique (…)" label without it drifting to match the selection.
  let autoLanguage = $state<string | null>(null);
  $effect(() => {
    if (!selectedEdition && detail?.language) autoLanguage = detail.language;
  });

  const editionsQuery = createApiQuery(() => ({
    key: keys.books.editions(SOURCE, id),
    fetch: () => getBookEditions(SOURCE, id),
    enabled: !!id,
  }));
  // Only worth showing a selector once there's an actual choice to make.
  const editions = $derived(
    (editionsQuery.data ?? []).length > 1 ? editionsQuery.data! : [],
  );

  // "" stands for the interface-language auto-pick. A work can have editions
  // in a dozen+ languages (e.g. Harry Potter) — a searchable dropdown scales
  // to that; a segmented control doesn't.
  const editionOptions = $derived([
    {
      value: "",
      label: autoLanguage
        ? `${m.book_edition_auto()} (${autoLanguage})`
        : m.book_edition_auto(),
    },
    ...editions
      .map((e) => ({ value: e.key, label: e.language ?? e.title }))
      .sort((a, b) => compareText(a.label, b.label)),
  ]);

  const entryTracking = createEntryTrackingMutations({
    detailKey: () => detailKey,
    detail: () => detail,
    entryId: (): string | undefined => entry?.id,
    upsert: (d) =>
      upsertBookEntry({
        source: d.source,
        sourceId: d.sourceId,
        status: "TO_READ",
        editionKey: d.editionKey,
        referencePageCount: d.pageCount,
      }),
    update: (id, changes: Parameters<typeof updateBookEntry>[1]) =>
      updateBookEntry(id, changes),
    remove: (id) => deleteBookEntry(id),
  });

  // The tracking mutations hide an entry while its removal can be undone.
  const entry = $derived.by(() => entryTracking.shown(detail?.entry));

  // Read here rather than in the saga block: the same-author carousel leaves
  // out the series' volumes, which the block already lists.
  const sagaKey = $derived(
    keys.books.saga(detail?.seriesKey ?? "", entry !== null),
  );
  const sagaQuery = createApiQuery(() => ({
    key: sagaKey,
    fetch: () => getBookSaga(detail!.seriesKey!).then((r) => r.saga),
    enabled: !!detail?.seriesKey,
    keepPreviousData: true,
  }));

  const { addMut, patchMut } = entryTracking;

  const saving = $derived(addMut.loading || patchMut.loading);

  let restoredEdition = $state(false);
  let editionSyncTarget = $state<string | null>(null);
  $effect(() => {
    if (!restoredEdition && entry) {
      restoredEdition = true;
      if (entry.editionKey) selectedEdition = entry.editionKey;
    }
  });
  $effect(() => {
    const editionKey = detail?.editionKey ?? null;
    const pageCount = detail?.pageCount ?? null;
    if (!restoredEdition || !entry || !editionKey || !pageCount) return;
    if (selectedEdition && editionKey !== selectedEdition) return;
    if (
      entry.editionKey === editionKey &&
      entry.referencePageCount === pageCount
    ) {
      editionSyncTarget = null;
      return;
    }
    if (editionSyncTarget === editionKey || patchMut.loading) return;
    editionSyncTarget = editionKey;
    patchMut.mutate({ editionKey, referencePageCount: pageCount });
  });
</script>

<svelte:head>
  <title
    >{detail
      ? `${detail.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if error}
  <PageError
    message={error}
    stale={!!detail}
    icon="book"
    backHref="/app/books" />
{/if}

{#if detail && !landing.held}
  <BookPage
    {detail}
    {detailKey}
    {entry}
    saga={sagaQuery.data ?? null}
    {sagaKey}
    editions={{
      options: editions.length > 0 ? editionOptions : [],
      value: selectedEdition ?? "",
      loading: bookQuery.loading,
      onChange: (value) => (selectedEdition = value || undefined),
    }}
    {saving}
    onAdd={() => addMut.mutate()}
    onPatch={(changes) => patchMut.mutate(changes)}
    onRemove={entryTracking.remove}
    onShare={() => (sharing = true)}
    onEnlargeCover={() => detail.coverUrl && (lightboxOpen = true)} />
{:else if !error}
  <DetailHeroSkeleton
    backHref="/app/books"
    backLabel={m.common_Books()}
    cover />
{/if}

{#if detail}
  {#if sharing && work}
    <ShareWorkModal
      {work}
      sendable={!detail?.isAdult}
      onclose={() => (sharing = false)} />
  {/if}

  {#if lightboxOpen && detail.coverUrl}
    <Lightbox
      images={[{ src: detail.coverUrl, alt: detail.title }]}
      onClose={() => (lightboxOpen = false)} />
  {/if}
{/if}
