<script lang="ts">
  import type { TrackCreditDto } from "#lib/api/generated/contracts.js";
  import CreatorNames from "#lib/creators/CreatorNames.svelte";
  import { creditSections } from "./track-credits";

  let { credits }: { credits: TrackCreditDto[] } = $props();

  const sections = $derived(creditSections(credits));
</script>

<div class="flex flex-col gap-3">
  {#each sections as section (section.title)}
    <section>
      <h3
        class="text-accent text-micro v2:text-fg v2:text-sm v2:tracking-normal v2:normal-case mb-1.5 font-semibold tracking-wide uppercase">
        {section.title}
      </h3>
      <dl
        class="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)] gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
        {#each section.rows as row (row.label)}
          <dt class="text-dim">{row.label}</dt>
          <dd><CreatorNames refs={row.artists} /></dd>
        {/each}
      </dl>
    </section>
  {/each}
</div>
