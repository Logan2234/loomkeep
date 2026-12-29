<script lang="ts">
  import type { DomainStatusBreakdownDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getBookStats } from "#lib/api/stats.js";
  import { m } from "#lib/paraglide/messages.js";
  import Figure from "#lib/stats/Figure.svelte";
  import FigureGrid from "#lib/stats/FigureGrid.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import type { Snippet } from "svelte";
  import ActivityYear from "./ActivityYear.svelte";
  import Extremes from "./Extremes.svelte";

  let {
    breakdown,
    locked,
    pile,
  }: {
    breakdown: DomainStatusBreakdownDto | undefined;
    locked: boolean;
    pile: Snippet;
  } = $props();

  const statsQuery = createApiQuery(() => ({
    key: keys.stats.books(),
    fetch: getBookStats,
  }));
  const books = $derived(statsQuery.data);
  const read = $derived(
    breakdown?.byStatus.find((s) => s.bucket === "DONE")?.count ?? 0,
  );

  const pages = (count: number) =>
    `${formatNumber(count)} ${m.book_page_short()}`;
  const extreme = (
    label: string,
    book: { title: string; pages: number; href: string } | null,
  ) =>
    book && {
      label,
      title: book.title,
      href: book.href,
      amount: pages(book.pages),
    };
</script>

{#if statsQuery.error}
  <p class="text-danger text-sm">{statsQuery.error}</p>
{:else if books}
  <FigureGrid columns={5}>
    <Figure value={books.pagesRead} label={m.stats_books_pages_read()} />
    <Figure
      value={read}
      label={m.stats_books_read()}
      hint={books.avgPagesPerRead === null
        ? null
        : m.stats_on_average({ amount: pages(books.avgPagesPerRead) })} />
    {@render pile()}
    <Figure
      value={books.pausedInProgressCount}
      label={m.stats_books_paused()} />
    <Figure value={books.rereadsCount} label={m.book_rereads()} />
  </FigureGrid>

  {#if !locked}
    <ActivityYear domain="BOOKS" />
    <SideBlock
      title={m.stats_books_top_authors()}
      note={books.distinctAuthorsCount === 1
        ? m.stats_distinct_author({ count: 1 })
        : m.stats_distinct_authors({ count: books.distinctAuthorsCount })}>
      {#if books.topAuthorsByPages.length > 0}
        <RankBars
          items={books.topAuthorsByPages.map((author) => ({
            label: author.author,
            value: author.pages,
            display: pages(author.pages),
          }))} />
      {:else}
        <p class="text-dim">{m.stats_books_no_pages()}</p>
      {/if}
      <Extremes
        items={[
          extreme(m.stats_book_longest(), books.longestBook),
          extreme(m.stats_book_shortest(), books.shortestBook),
        ]} />
    </SideBlock>
  {/if}
{/if}
