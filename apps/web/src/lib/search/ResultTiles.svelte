<script lang="ts" module>
  import type { WorkStatus } from "#lib/work/work-status.js";

  /** A catalogue's result, whatever its domain. */
  export interface ResultTile {
    href: string;
    title: string;
    coverUrl: string | null;
    adult?: boolean;
    status: WorkStatus | null;
    meta: string;
    note?: string;
  }
</script>

<script lang="ts">
  import { longpress } from "#lib/actions/longpress.js";
  import TileGrid from "#lib/work/TileGrid.svelte";
  import WorkTile from "#lib/work/WorkTile.svelte";
  import {
    getSearchSelection,
    pressToSelect,
  } from "./search-selection.svelte.js";

  // A domain's results on the search page, and on an empty library's search.
  let {
    works,
    onadd,
    square = false,
    loading = 0,
  }: {
    works: ResultTile[];
    onadd: (index: number) => void;
    square?: boolean;
    loading?: number;
  } = $props();

  // Only on the search page itself: a library page's preview has none.
  const selection = getSearchSelection();
</script>

<div use:longpress={pressToSelect(selection)}>
  <TileGrid {loading} {square}>
    {#each works as work, i (work.href)}
      <WorkTile {...work} {square} {selection} onAdd={() => onadd(i)} />
    {/each}
  </TileGrid>
</div>
