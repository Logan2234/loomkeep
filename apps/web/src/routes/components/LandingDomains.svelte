<script lang="ts">
  import EarlyAccessBadge from "#lib/premium/EarlyAccessBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { slide } from "svelte/transition";
  import {
    appsFor,
    RIVALS_V2,
    SALLE_ICONS,
    type Salle,
    SALLES_V2,
  } from "./landing-content";

  let { hosted }: { hosted: boolean } = $props();

  const shipped = SALLES_V2.filter((salle) => salle.shipped);
  const open = shipped.filter((salle) => !salle.earlyAccess);
  const early = shipped.filter((salle) => salle.earlyAccess);
  const planned = SALLES_V2.filter((salle) => !salle.shipped);

  const GROUPS = [
    { title: m.landing_v2_domains_open, salles: open },
    { title: m.common_early_access, salles: early },
    { title: m.landing_v2_domains_planned, salles: planned },
  ];

  // One row per app someone following everything would need.
  const APPS = appsFor(
    SALLES_V2.map((salle) => salle.id),
    RIVALS_V2,
  ).apps;

  let picked = $state<Salle[]>(open.map((salle) => salle.id));
  let showDetail = $state(false);

  const needed = $derived(appsFor(picked, RIVALS_V2).apps);
  const missing = $derived(planned.some(({ id }) => picked.includes(id)));
  const partial = $derived(early.some(({ id }) => picked.includes(id)));

  const verdict = $derived.by(() => {
    const count = needed.length;
    if (count === 0) return m.landing_v2_verdict_none();

    if (count === 1) {
      if (missing) return m.landing_v2_verdict_planned_one();
      return partial
        ? m.landing_v2_verdict_early_one()
        : m.landing_v2_verdict_one();
    }

    return missing || partial
      ? m.landing_v2_verdict_planned({ count })
      : m.landing_v2_verdict_many({ count });
  });

  function toggle(id: Salle) {
    picked = picked.includes(id)
      ? picked.filter((other) => other !== id)
      : [...picked, id];
  }

  const colorOf = (color: string | null) => color ?? "var(--dim)";
</script>

{#snippet cell(
  salle: (typeof SALLES_V2)[number],
  state: "yes" | "no" | "early" | "planned",
)}
  {@const labels = {
    yes: m.common_yes,
    no: m.common_no,
    early: m.common_early_access,
    planned: m.landing_v2_table_planned,
  }}
  <span
    role="img"
    aria-label={labels[state]()}
    class="inline-block h-4 w-4 rounded-full border-2 align-middle transition-[background-color,border-color,opacity] duration-250 {state ===
    'planned'
      ? 'border-dashed'
      : ''}"
    class:opacity-35={!picked.includes(salle.id)}
    style={state === "yes" || state === "early"
      ? `background: linear-gradient(90deg, ${colorOf(salle.color)} ${state === "yes" ? 100 : 50}%, transparent 0); border-color: ${colorOf(salle.color)}`
      : `border-color: ${state === "planned" ? "var(--dim)" : "var(--border)"}`}>
  </span>
{/snippet}

<section
  id="programme"
  aria-labelledby="domains-title"
  class="mx-auto max-w-6xl scroll-mt-4 px-5 py-16 md:py-22">
  <div class="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[5fr_6fr]">
    <div>
      <h2
        id="domains-title"
        class="font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
        {m.landing_v2_domains_title()}
      </h2>
      <p class="text-soft mt-4 max-w-md">{m.landing_v2_domains_body()}</p>

      {#if hosted}
        {#each GROUPS as group (group.title)}
          <h3
            id="group-{group.salles[0].id}"
            class="text-dim mt-6 mb-2 text-sm">
            {group.title()}
          </h3>
          <div
            role="group"
            aria-labelledby="group-{group.salles[0].id}"
            class="flex flex-wrap gap-2">
            {#each group.salles as salle (salle.id)}
              {@const on = picked.includes(salle.id)}
              <button
                type="button"
                aria-pressed={on}
                onclick={() => toggle(salle.id)}
                class="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3.5 font-semibold transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] {on
                  ? 'bg-surface-2 hover:bg-(--surface-2-hover)'
                  : 'text-dim ring-border hover:bg-hover ring-1 ring-inset'}">
                <span
                  class="transition-colors duration-150"
                  style={on ? `color: ${colorOf(salle.color)}` : undefined}>
                  <Icon name={SALLE_ICONS[salle.id]} class="h-4.5 w-4.5" />
                </span>
                {salle.label()}
              </button>
            {/each}
          </div>
        {/each}
        <p class="text-dim mt-3 max-w-md text-sm">
          {m.landing_v2_domains_manga_note()}
        </p>
      {/if}
    </div>

    {#if hosted}
      <div class="min-w-0">
        <p aria-live="polite" class="mb-4 text-xl font-bold text-balance">
          {verdict}
        </p>
        <table class="w-full table-fixed border-collapse">
          <thead>
            <tr class="text-dim">
              <th
                scope="col"
                class="w-[34%] py-2 text-left text-sm font-medium">
                {m.landing_v2_table_app()}
              </th>
              {#each SALLES_V2 as salle (salle.id)}
                <th scope="col" class="py-2" title={salle.label()}>
                  <span class="sr-only">{salle.label()}</span>
                  <Icon
                    name={SALLE_ICONS[salle.id]}
                    class="mx-auto h-4.5 w-4.5" />
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each APPS as app (app.name)}
              <tr>
                <th
                  scope="row"
                  class="truncate py-2 text-left text-sm font-medium transition-colors duration-200 md:text-base"
                  class:text-dim={!needed.includes(app)}>
                  {app.name}
                </th>
                {#each SALLES_V2 as salle (salle.id)}
                  <td class="text-center">
                    {@render cell(
                      salle,
                      app.full.includes(salle.id) ? "yes" : "no",
                    )}
                  </td>
                {/each}
              </tr>
            {/each}
            <tr class="bg-surface-2">
              <th
                scope="row"
                class="rounded-l-[10px] py-3.5 pl-3 text-left font-bold">
                {m.common_loomkeep()}
              </th>
              {#each SALLES_V2 as salle (salle.id)}
                <td class="text-center last:rounded-r-[10px]">
                  {@render cell(
                    salle,
                    salle.earlyAccess
                      ? "early"
                      : salle.shipped
                        ? "yes"
                        : "planned",
                  )}
                </td>
              {/each}
            </tr>
          </tbody>
        </table>

        <button
          type="button"
          aria-expanded={showDetail}
          aria-controls="services"
          onclick={() => (showDetail = !showDetail)}
          class="btn btn-ghost mt-6">
          <Icon
            name="chevron-right"
            class="h-4 w-4 transition-transform duration-200 {showDetail
              ? 'rotate-90'
              : ''}" />
          {showDetail ? m.landing_v2_detail_hide() : m.landing_v2_detail_show()}
        </button>
      </div>
    {/if}
  </div>

  {#if hosted}
    <div id="services">
      {#if showDetail}
        <div transition:slide={{ duration: prefersReducedMotion() ? 0 : 250 }}>
          <p class="text-soft max-w-2xl pt-10">
            {m.landing_v2_detail_note()}
          </p>
          <ul class="mt-6 grid gap-x-16 gap-y-7 md:grid-cols-2">
            {#each RIVALS_V2 as rival (rival.name)}
              {@const covers = SALLES_V2.filter(({ id }) =>
                rival.full.includes(id),
              ).map(({ label }) => label())}
              <li>
                <h3 class="font-bold">{rival.name}</h3>
                <p class="text-dim text-sm first-letter:uppercase">
                  {[
                    ...covers,
                    rival.partial?.what(),
                    rival.selfHost && m.landing_v2_detail_selfhost(),
                    rival.price(),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p class="text-soft mt-1 text-sm">{rival.note()}</p>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
  {/if}

  <ul class="mt-12 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-5">
    {#each shipped as salle (salle.id)}
      <li>
        <p class="flex items-center gap-2 font-bold">
          <span style="color: {colorOf(salle.color)}">
            <Icon name={SALLE_ICONS[salle.id]} class="h-4.5 w-4.5" />
          </span>
          {salle.label()}
          {#if salle.earlyAccess}<EarlyAccessBadge />{/if}
        </p>
        <p class="text-soft mt-1.5 text-sm">{salle.detail()}</p>
      </li>
    {/each}
  </ul>
  {#if !hosted}
    <p class="text-dim mt-8 text-sm">
      {m.landing_v2_domains_planned_line({
        domains: planned
          .map(({ label }) => label().toLocaleLowerCase(getLocale()))
          .join(", "),
      })}
      {m.landing_v2_domains_manga_note()}
    </p>
  {/if}
</section>
