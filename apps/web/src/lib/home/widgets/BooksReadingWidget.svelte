<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type {
    BookEntryDto,
    HomeWidgetBody,
  } from "#lib/api/generated/contracts.js";
  import { listBooks } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    type HomeWidgetSort,
    type BookSortKey,
  } from "@loomkeep/shared/contracts";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { ENTRY_SORTS } from "./sorts";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.booksReading;
  const SORTS: Partial<Record<HomeWidgetSort, BookSortKey>> = {
    ...ENTRY_SORTS,
    progress: "progress",
  };

  const sort = $derived(widget.config?.sort ?? "recent");
  const booksQuery = createApiQuery(() => ({
    key: keys.books.reading(sort),
    fetch: () =>
      listBooks({
        statuses: ["READING"],
        sort: SORTS[sort],
      }).then((r) => r.items),
    enabled: !!auth.user,
  }));

  function pct(e: BookEntryDto): number | null {
    if (!e.book.pageCount) return null;
    return Math.round((e.currentPage / e.book.pageCount) * 100);
  }
  const pages = (e: BookEntryDto) => {
    const { currentPage: page } = e;
    const total = e.book.pageCount;

    if (isUiV2())
      return total
        ? m.book_page_position({ page, total })
        : m.book_page_reached({ page });

    return total
      ? `${m.book_page_short()} ${page} / ${total}`
      : `${m.book_page_short()} ${page}`;
  };
  const progressLabel = (e: BookEntryDto) =>
    m.common_selection_summary({
      label: m.book_reading_progress(),
      selection: e.book.title,
    });
</script>

<WidgetShell icon={def.icon} title={def.title()} href="/app/books">
  <!-- The other way round from the video widgets: a list by default (the
       page matters more than the cover), covers side by side only once the
       widget is wide enough for several. -->
  <PosterRail
    display={widget.config?.display}
    label={def.title()}
    items={booksQuery.data ?? []}
    keyOf={(e) => e.id}
    info={(e) => {
      const value = pct(e);
      return {
        href: workPath({ domain: "BOOKS", sourceId: e.book.sourceId }),
        title: e.book.title,
        imageUrl: e.book.coverUrl,
        subtitle: pages(e),
        progress:
          value === null ? undefined : { value, label: progressLabel(e) },
      };
    }}
    {size}
    metaHeight={26}
    stripMinWidth={480}
    loading={booksQuery.loading}
    emptyArt="book"
    empty={m.home_nothing_reading()}>
    {#snippet meta(e)}
      {@const p = pct(e)}
      {#if p !== null}
        <ProgressBar
          value={p}
          label={progressLabel(e)}
          height="h-1"
          class="mt-1" />
      {/if}
      <p class="timecode text-micro mt-0.5 truncate">{pages(e)}</p>
    {/snippet}
  </PosterRail>
</WidgetShell>
