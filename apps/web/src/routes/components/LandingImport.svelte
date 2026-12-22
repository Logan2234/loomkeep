<script lang="ts">
  import { type Snippet } from "svelte";
  import { FEEDBACK_URL } from "#lib/constants/external-links.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { IMPORTS_DONE, IMPORTS_TODO } from "./landing-content";

  let { cta, hosted }: { cta: Snippet; hosted: boolean } = $props();

  // What each guide says (apps/docs/src/content/docs/guide/imports): keep
  // them in step.
  const SOURCES = [
    {
      value: "tvtime",
      label: "TV Time",
      file: m.landing_import_tvtime_file,
      yes: [
        m.landing_import_tvtime_yes_1,
        m.landing_import_tvtime_yes_2,
        m.landing_import_tvtime_yes_3,
        m.landing_import_tvtime_yes_4,
      ],
      no: [
        m.landing_import_tvtime_no_1,
        m.landing_import_tvtime_no_2,
        m.landing_import_tvtime_no_3,
      ],
    },
    {
      value: "trakt",
      label: "Trakt",
      file: m.landing_import_trakt_file,
      yes: [
        m.landing_import_trakt_yes_1,
        m.landing_import_trakt_yes_2,
        m.common_favorites,
        m.landing_import_trakt_yes_4,
      ],
      no: [
        m.landing_import_trakt_no_1,
        m.landing_import_trakt_no_2,
        m.landing_import_trakt_no_3,
      ],
    },
    {
      value: "goodreads",
      label: "Goodreads",
      file: m.landing_import_goodreads_file,
      yes: [
        m.landing_import_goodreads_yes_1,
        m.landing_import_goodreads_yes_2,
        m.landing_import_goodreads_yes_3,
        m.landing_import_goodreads_yes_4,
      ],
      no: [m.landing_import_goodreads_no_1],
    },
  ];

  const others = IMPORTS_DONE.filter(
    (done) => !SOURCES.some((source) => source.label === done.name),
  );

  let picked = $state(SOURCES[0].value);
  let changed = $state(false);
  const source = $derived(SOURCES.find(({ value }) => value === picked)!);
</script>

<section
  id="import"
  aria-labelledby="import-title"
  class="bg-surface scroll-mt-4">
  <div class="mx-auto max-w-6xl px-5 py-16 md:py-22">
    <div class="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
      <div class="max-w-xl">
        <h2
          id="import-title"
          class="font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
          {m.landing_v2_import_title()}
        </h2>
        <p class="text-soft mt-4 max-w-lg">{m.landing_v2_import_body()}</p>
      </div>
      <SegmentedControl
        label={m.landing_v2_import_from()}
        options={SOURCES}
        value={picked}
        onChange={(value) => {
          picked = value;
          changed = true;
        }} />
    </div>

    <!-- One grid cell per source, all on the same spot: the section keeps its
         height, so nothing below moves when another app is picked. -->
    <div class="mt-10 grid" aria-live="polite">
      {#each SOURCES as { value, file, yes, no } (value)}
        {@const shown = source.value === value}
        <div
          class="col-start-1 row-start-1 grid content-start gap-x-16 gap-y-8 md:grid-cols-[3fr_2fr] {shown
            ? ''
            : 'invisible'}"
          class:arrive={shown && changed}>
          <div>
            <h3 class="mb-3 font-bold">
              {m.landing_v2_import_yes({ file: file() })}
            </h3>
            <ul>
              {#each yes as line, index (line)}
                <li
                  class="line flex items-center gap-3.5 py-2.5"
                  style="--delay: {index * 70}ms">
                  <span
                    class="bg-btn text-btn-fg grid h-7 w-7 shrink-0 place-items-center rounded-lg">
                    <Icon name="check" class="h-4 w-4" />
                  </span>
                  {line()}
                </li>
              {/each}
            </ul>
          </div>
          <div>
            <h3 class="mb-3 font-bold">{m.landing_v2_import_no()}</h3>
            <ul>
              {#each no as line, index (line)}
                <li
                  class="line text-dim py-2.5"
                  style="--delay: {200 + index * 60}ms">
                  {line()}
                </li>
              {/each}
            </ul>
          </div>
        </div>
      {/each}
    </div>

    <dl class="mt-10 grid gap-5">
      <div>
        <dt class="mb-1 font-bold">{m.landing_v2_import_others()}</dt>
        <dd class="text-soft">
          {others.map(({ name }) => name).join(", ")}.
        </dd>
      </div>
      <div>
        <dt class="mb-1 font-bold">{m.landing_v2_import_todo()}</dt>
        <dd class="text-dim">
          {IMPORTS_TODO.map(({ name }) => name).join(", ")}.
          {#if hosted}
            {m.landing_import_missing_lead()}
            <a
              href={FEEDBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              class="link-accent">
              {m.landing_import_missing_link()}
            </a>.
          {/if}
        </dd>
      </div>
    </dl>
    <div class="mt-8">{@render cta()}</div>
  </div>
</section>

<style>
  .arrive .line {
    animation: arrive 0.3s var(--delay) ease-out both;
  }

  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
</style>
