<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";
  import { levelProgress, xpForLevel } from "@loomkeep/shared/rules";
  import {
    DEMO_START,
    DEMO_WORKS,
    demoGain,
    type DemoWork,
  } from "./landing-demo";

  const DAYS_SHOWN = 7;
  const START_XP = xpForLevel(DEMO_START.nextLevel) - DEMO_START.missingXp;

  let selected = $state.raw(DEMO_WORKS[0]);
  let steps = $state<Record<string, number>>({});
  let xp = $state(START_XP);
  let activeToday = $state(false);
  let sessionToday = $state(false);
  // `count` replays the sweep and the XP on every press.
  let press = $state({ count: 0, gain: 0 });

  const stepOf = (work: DemoWork) => steps[work.id] ?? 0;
  const isDone = (work: DemoWork) => stepOf(work) === work.steps;

  const step = $derived(stepOf(selected));
  const done = $derived(isDone(selected));
  const percent = $derived(selected.percent(step));
  const level = $derived(levelProgress(xp));
  const streak = $derived(DEMO_START.streakDays + (activeToday ? 1 : 0));
  const next = $derived(DEMO_WORKS.find((work) => !isDone(work)));

  function select(work: DemoWork) {
    selected = work;
    press = { count: 0, gain: 0 };
  }

  function restart() {
    steps = {};
    xp = START_XP;
    activeToday = false;
    sessionToday = false;
    select(DEMO_WORKS[0]);
  }

  function advance() {
    if (done) {
      if (next) select(next);
      else restart();
      return;
    }

    const gain = demoGain(selected, step, sessionToday);
    if (selected.isSession(step)) sessionToday = true;
    activeToday = true;
    xp += gain;
    press = { count: press.count + 1, gain };
    steps[selected.id] = step + 1;
  }
</script>

{#snippet bar(value: number, color: string)}
  <div class="bg-surface-2 h-2 overflow-hidden rounded-full">
    <span
      class="block h-full origin-left rounded-full transition-[width] duration-450 ease-out {color}"
      style="width: {value}%"></span>
  </div>
{/snippet}

<section aria-labelledby="demo-title" class="relative overflow-hidden">
  <div
    class="light pointer-events-none absolute inset-y-0 -left-[15%] w-[90%]"
    style="background-color: {selected.light}"
    aria-hidden="true">
  </div>

  <div class="relative mx-auto max-w-6xl px-5 py-14 md:pb-20">
    <h2
      id="demo-title"
      class="font-display text-3xl font-extrabold tracking-tight md:text-5xl">
      {m.landing_demo_title()}
    </h2>

    <div
      class="mt-8 grid items-center gap-x-14 gap-y-8 md:mt-10 md:grid-cols-[15rem_1fr] lg:grid-cols-[15rem_1fr_17.5rem]">
      <div class="flex h-54 items-center md:h-90">
        <div class="relative w-36 overflow-hidden rounded-[10px] md:w-60">
          <Poster
            src={selected.cover}
            title={selected.title}
            square={selected.square}
            draggable={false}
            alt="" />
          {#if press.count > 0}
            {#key press.count}
              <span class="sweep" aria-hidden="true"></span>
            {/key}
          {/if}
        </div>
      </div>

      <div class="min-w-0">
        <h3
          class="font-display text-3xl leading-tight font-extrabold tracking-tight text-balance">
          {selected.title}
        </h3>
        <p aria-live="polite" class="text-soft mt-2 text-base">
          {selected.progress(step)}
          {#if press.gain > 0}
            <span class="sr-only">
              {m.landing_demo_xp({ count: press.gain })}
            </span>
          {/if}
        </p>
        <!-- Kept in place for a game or an album, which have no bar. -->
        <div class="mt-4 h-2">
          {#if percent !== null}{@render bar(percent, "bg-btn")}{/if}
        </div>
        <div class="mt-9 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span class="relative">
            <button
              type="button"
              class="btn btn-primary btn-lg"
              onclick={advance}>
              {#if !done}<Icon name="check" class="h-4.5 w-4.5" />{/if}
              {#if !done}
                {selected.action(step)}
              {:else if next}
                {m.landing_demo_next({ title: next.title })}
              {:else}
                {m.landing_demo_restart()}
              {/if}
            </button>
            {#if press.gain > 0}
              {#key press.count}
                <span class="gain text-accent" aria-hidden="true">
                  {m.landing_demo_xp({ count: press.gain })}
                </span>
              {/key}
            {/if}
          </span>
          {#if done}
            <span class="flex items-center gap-2 font-semibold">
              <Icon name="check" class="text-success h-4.5 w-4.5" />
              {selected.done()}
            </span>
          {/if}
        </div>
      </div>

      <div class="min-w-0 md:col-start-2 lg:col-start-auto">
        <p class="mb-2 flex items-baseline justify-between gap-3">
          <span class="font-bold">
            {m.landing_demo_level({ level: level.level })}
          </span>
          <span class="text-soft text-sm">
            {m.landing_demo_level_xp({
              xp: formatNumber(level.xpInLevel),
              total: formatNumber(level.xpInLevel + level.xpToNext),
            })}
          </span>
        </p>
        {@render bar(
          (level.xpInLevel / (level.xpInLevel + level.xpToNext)) * 100,
          "bg-fg",
        )}

        <p class="mt-6 mb-2.5 font-bold">
          {m.landing_demo_streak({ days: streak })}
        </p>
        <div class="flex gap-2" aria-hidden="true">
          {#each { length: DAYS_SHOWN }, day (day)}
            <span
              class="h-2 flex-1 rounded-full transition-colors duration-400 {day <
                DAYS_SHOWN - 1 || activeToday
                ? 'bg-btn'
                : 'bg-surface-2'}"></span>
          {/each}
        </div>
        <p class="text-soft mt-3 text-sm">
          {activeToday
            ? m.landing_demo_today_done()
            : m.landing_demo_today_todo()}
        </p>
      </div>
    </div>

    <div
      role="group"
      aria-label={m.landing_demo_pick()}
      class="mt-10 flex flex-wrap items-end gap-3 md:gap-4">
      {#each DEMO_WORKS as work (work.id)}
        <button
          type="button"
          aria-pressed={work === selected}
          aria-label={work.title}
          title={work.title}
          onclick={() => select(work)}
          class="w-14 rounded-lg transition-transform duration-200 ease-out hover:-translate-y-1 active:scale-[0.96] motion-reduce:hover:translate-y-0 md:w-20 {work ===
          selected
            ? 'ring-btn ring-offset-bg ring-2 ring-offset-2'
            : ''}">
          <Poster
            src={work.cover}
            title={work.title}
            alt=""
            square={work.square}
            caption={false}
            draggable={false}
            class="rounded-lg" />
        </button>
      {/each}
    </div>
  </div>
</section>

<style>
  .light {
    opacity: 0.16;
    mask-image: radial-gradient(closest-side, #000, transparent);
    transition: background-color 0.6s ease;
  }

  :global(.dark) .light {
    opacity: 0.3;
  }

  .sweep {
    position: absolute;
    inset: 0;
    width: 45%;
    background: linear-gradient(
      90deg,
      transparent,
      rgb(255 255 255 / 0.55),
      transparent
    );
    transform: translateX(-130%);
    animation: sweep 0.7s ease-out;
  }

  .gain {
    position: absolute;
    top: -1.75rem;
    right: 0.75rem;
    font-weight: 700;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    animation: gain 1.2s ease-out;
  }

  @keyframes sweep {
    from {
      transform: translateX(-130%) skewX(-18deg);
    }
    to {
      transform: translateX(230%) skewX(-18deg);
    }
  }

  @keyframes gain {
    0% {
      opacity: 0;
      transform: translateY(6px) scale(0.9);
    }
    25% {
      opacity: 1;
      transform: translateY(-4px) scale(1.06);
    }
    70% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translateY(-9px);
    }
  }
</style>
