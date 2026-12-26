<script lang="ts">
  import type { ImportReportDto } from "#lib/api/generated/contracts.js";
  import ListFan from "#lib/lists/ListFan.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Figure from "#lib/stats/Figure.svelte";
  import {
    importReportLabel,
    importReportSubtitle,
  } from "./import-presentation";

  // The V2's end of an import: what came in, a few of its covers, its figures.
  let {
    report,
    source,
    covers,
    note,
    href,
    onrestart,
  }: {
    report: ImportReportDto;
    /** The name of where it came from. */
    source: string;
    covers: string[];
    note?: string;
    /** The library it went to. */
    href: string;
    onrestart: () => void;
  } = $props();
</script>

<section>
  <div class="group flex flex-wrap items-center gap-x-9 gap-y-5">
    {#if covers.length > 0}<ListFan {covers} />{/if}
    <div class="min-w-0 flex-1 basis-60">
      <h2 class="font-display text-[1.75rem] leading-tight font-bold">
        {m.library_added_title()}
      </h2>
      <p class="text-soft mt-1.5">{m.import_done_from({ source })}</p>
      {#if report.overwrite}
        <p class="text-danger mt-1 text-sm font-semibold">
          {m.import_data_replaced()}
        </p>
      {/if}
    </div>
  </div>

  <div class="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
    {#each report.tiles as tile, index (tile.id ?? index)}
      <Figure
        large
        value={tile.value}
        label={importReportLabel(tile)}
        hint={importReportSubtitle(tile)} />
    {/each}
  </div>

  {#if note}<p class="text-soft mt-6 text-[0.9375rem]">{note}</p>{/if}

  <div class="mt-8 flex flex-wrap gap-2.5">
    <a {href} class="btn btn-primary">{m.library_view_own()}</a>
    <button type="button" class="btn btn-ghost" onclick={onrestart}>
      {m.import_new()}
    </button>
  </div>
</section>
