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
  import CoverShelf from "../CoverShelf.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import PosterRail from "../PosterRail.svelte";
  import type { Snippet } from "svelte";
  import { formatPercent } from "#lib/ui/format.js";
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

    return total
      ? `${m.book_page_short()} ${page} / ${total}`
      : `${m.book_page_short()} ${page}`;
  };
  /** What is left, or the page reached in a book whose length is unknown. */
  const left = (e: BookEntryDto) => {
    if (!e.book.pageCount) return m.book_page_reached({ page: e.currentPage });
    const count = Math.max(0, e.book.pageCount - e.currentPage);
    return count > 1
      ? m.home_pages_left_many({ count })
      : m.home_pages_left_one({ count });
  };
  const hrefOf = (e: BookEntryDto) =>
    workPath({ domain: "BOOKS", sourceId: e.book.sourceId });
  const percentOf = (e: BookEntryDto) => {
    const value = pct(e);
    return value === null ? undefined : formatPercent(value);
  };
  const barOf = (e: BookEntryDto) => {
    const value = pct(e);
    return value === null ? undefined : { value, label: progressLabel(e) };
  };
  const progressLabel = (e: BookEntryDto) =>
    m.common_selection_summary({
      label: m.book_reading_progress(),
      selection: e.book.title,
    });
</script>

<!-- Wide, each book has its figures beside its cover, and fills the line. -->
{#snippet beside(e: BookEntryDto, height: number, usual: Snippet)}
  {#if height >= 130 && size.width >= 480}
    {@const cover = Math.min(height - 4, 150)}
    <a
      href={hrefOf(e)}
      class="group isolate mr-2 flex w-56 items-start gap-3.5">
      <span class="shrink-0" style:width={`${Math.round((cover * 2) / 3)}px`}>
        <CoverFrame src={e.book.coverUrl} glow={false} class="rounded-[10px]">
          <Poster src={e.book.coverUrl} title={e.book.title} alt="" seasonal />
        </CoverFrame>
      </span>
      <span class="min-w-0 flex-1 pt-0.5">
        <span
          class="group-hover:text-accent line-clamp-2 leading-5 font-semibold transition-colors duration-150">
          {e.book.title}
        </span>
        {#if e.book.authors[0]}
          <span class="text-soft mt-0.5 block truncate text-sm">
            {e.book.authors[0]}
          </span>
        {/if}
        {#if barOf(e)}
          <span
            class="font-display mt-2 block text-2xl leading-7 font-extrabold">
            {percentOf(e)}
          </span>
        {/if}
        <span class="text-soft mb-2 block text-[0.84375rem]">{left(e)}</span>
        {#if barOf(e)}<ProgressBar {...barOf(e)!} height="h-1" />{/if}
      </span>
    </a>
  {:else}
    {@render usual()}
  {/if}
{/snippet}

<WidgetShell icon={def.icon} title={def.title()} href="/app/books">
  {#if isUiV2()}
    <CoverShelf
      display={widget.config?.display}
      label={def.title()}
      items={booksQuery.data ?? []}
      keyOf={(e) => e.id}
      itemOf={(e) => ({
        href: hrefOf(e),
        title: e.book.title,
        imageUrl: e.book.coverUrl,
        detail: left(e),
        progress: barOf(e),
        rowBadge: percentOf(e),
      })}
      {size}
      stripMinWidth={480}
      loading={booksQuery.loading}
      emptyArt="book"
      empty={m.home_nothing_reading()}
      customCard={beside} />
  {:else}
    <!-- The other way round from the video widgets: a list by default (the
       page matters more than the cover), covers side by side only once the
       widget is wide enough for several. -->
    <PosterRail
      display={widget.config?.display}
      label={def.title()}
      items={booksQuery.data ?? []}
      keyOf={(e) => e.id}
      info={(e) => {
        return {
          href: workPath({ domain: "BOOKS", sourceId: e.book.sourceId }),
          title: e.book.title,
          imageUrl: e.book.coverUrl,
          subtitle: pages(e),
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
  {/if}
</WidgetShell>
