<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import {
    DATE_LONG_OPTIONS,
    MONTH_YEAR_OPTIONS,
    formatDate,
  } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { onMount, tick, untrack } from "svelte";
  import { fly, scale } from "svelte/transition";
  import {
    addDays,
    addMonths,
    type Day,
    isWithin,
    monthDays,
    monthOf,
    today,
  } from "./calendar";
  import Icon from "./Icon.svelte";

  // One month to pick a day in, or the two ends of a period. Its title opens
  // the years, then the months: going back ten years takes three clicks.
  let {
    from = "",
    to = "",
    min,
    max,
    range = false,
    autofocus = false,
    onpick,
  }: {
    /** The day picked, or the first of the period. */
    from?: Day;
    to?: Day;
    min?: Day;
    max?: Day;
    /** The days up to the pointer light up until the second end is picked. */
    range?: boolean;
    /** For a calendar that opens: the arrow keys work at once. */
    autofocus?: boolean;
    onpick: (day: Day) => void;
  } = $props();

  const YEARS_BACK = 100;
  const YEARS_AHEAD = 10;
  const reduced = prefersReducedMotion();
  const now = today();

  function reachable(day: Day): Day {
    if (max && day > max) return max;
    if (min && day < min) return min;
    return day;
  }

  let grid = $state<HTMLElement | null>(null);
  let view = $state<"days" | "months" | "years">("days");
  let month = $state(untrack(() => monthOf(reachable(to || from || now))));
  let direction = $state(1);
  let hovered = $state<Day | null>(null);

  const days = $derived(monthDays(month));
  const year = $derived(Number(month.slice(0, 4)));
  const weekdays = $derived(
    days
      .slice(0, 7)
      .map((day) => ({ day, name: formatDate(day, { weekday: "narrow" }) })),
  );
  const years = $derived.by(() => {
    const current = Number(now.slice(0, 4));
    const last = max ? Number(max.slice(0, 4)) : current + YEARS_AHEAD;
    const first = min ? Number(min.slice(0, 4)) : current - YEARS_BACK;
    return Array.from({ length: last - first + 1 }, (_, i) => last - i);
  });
  const months = $derived(
    Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01-01`, i)),
  );

  const end = $derived(to || (range && from ? hovered : null));
  const first = $derived(end && end < from ? end : from);
  const last = $derived(end && end < from ? from : end);

  const isEnd = (day: Day) => day === from || (!!to && day === to);
  const isBetween = (day: Day) => !!last && day > first && day < last;
  const hasDay = (firstDay: Day) =>
    isWithin(addDays(addMonths(firstDay, 1), -1), min) &&
    isWithin(firstDay, undefined, max);

  const canGoBack = $derived(!min || month > min);
  const canGoOn = $derived(!max || addMonths(month, 1) <= max);

  /** The one day the Tab key stops on. */
  const stop = $derived(
    [to, from, now].find(
      (day) => day && monthOf(day) === month && isWithin(day, min, max),
    ) ?? days.find((day) => monthOf(day) === month && isWithin(day, min, max)),
  );

  function show(target: Day) {
    direction = target < month ? -1 : 1;
    month = monthOf(target);
    view = "days";
  }

  async function focusDay(day: Day) {
    if (monthOf(day) !== month) show(day);
    await tick();
    grid?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
  }

  const MOVES: Record<string, (day: Day) => Day> = {
    ArrowLeft: (day) => addDays(day, -1),
    ArrowRight: (day) => addDays(day, 1),
    ArrowUp: (day) => addDays(day, -7),
    ArrowDown: (day) => addDays(day, 7),
    PageUp: (day) => addMonths(day, -1),
    PageDown: (day) => addMonths(day, 1),
  };

  function onkeydown(event: KeyboardEvent) {
    const day = (event.target as HTMLElement).dataset.day;
    const move = MOVES[event.key];
    if (!day || !move) return;
    event.preventDefault();
    void focusDay(reachable(move(day)));
  }

  function pick(day: Day) {
    if (monthOf(day) !== month) show(day);
    onpick(day);
  }

  /** The list of years opens on the one shown. */
  function centre(node: HTMLElement) {
    const current = node.querySelector<HTMLElement>("[aria-pressed='true']");
    if (current) node.scrollTop = current.offsetTop - node.clientHeight / 2;
  }

  // Its panel is placed, hence visible, a frame after it opens.
  onMount(() => {
    if (!autofocus) return;
    const frame = requestAnimationFrame(() => {
      if (stop) void focusDay(stop);
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<div class="calendar">
  <div class="mb-1 flex items-center gap-0.5">
    <button
      type="button"
      class="head font-display flex min-w-0 flex-1 items-center gap-1.5 px-2.5 text-left text-lg font-bold first-letter:uppercase"
      aria-expanded={view !== "days"}
      aria-label={m.common_date_choose_year({
        month: formatDate(month, MONTH_YEAR_OPTIONS),
      })}
      onclick={() => (view = view === "days" ? "years" : "days")}>
      {view === "months" ? year : formatDate(month, MONTH_YEAR_OPTIONS)}
      <Icon
        name="chevron-down"
        class="text-dim h-4 w-4 shrink-0 transition-[rotate] duration-200 motion-reduce:transition-none {view ===
        'days'
          ? ''
          : 'rotate-180'}" />
    </button>
    <button
      type="button"
      class="head text-soft grid w-10 place-items-center"
      aria-label={m.common_date_previous_month()}
      disabled={!canGoBack}
      onclick={() => show(addMonths(month, -1))}>
      <Icon name="chevron-left" class="h-5 w-5" />
    </button>
    <button
      type="button"
      class="head text-soft grid w-10 place-items-center"
      aria-label={m.common_date_next_month()}
      disabled={!canGoOn}
      onclick={() => show(addMonths(month, 1))}>
      <Icon name="chevron-right" class="h-5 w-5" />
    </button>
  </div>

  <div class="h-69 overflow-hidden">
    {#if view === "days"}
      <div
        class="text-dim grid grid-cols-7 text-center text-sm leading-8"
        aria-hidden="true">
        {#each weekdays as { day, name } (day)}<span>{name}</span>{/each}
      </div>
      {#key month}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <div
          bind:this={grid}
          role="group"
          aria-label={formatDate(month, MONTH_YEAR_OPTIONS)}
          class="grid grid-cols-7 gap-y-0.5"
          in:fly={{ x: direction * 26, duration: reduced ? 0 : 220 }}
          {onkeydown}
          onpointerleave={() => (hovered = null)}>
          {#each days as day (day)}
            <button
              type="button"
              data-day={day}
              class={[
                "day",
                monthOf(day) !== month && "outside",
                isEnd(day) && "picked",
                isBetween(day) && "between",
              ]}
              tabindex={day === stop ? 0 : -1}
              aria-label={formatDate(day, DATE_LONG_OPTIONS)}
              aria-pressed={isEnd(day)}
              aria-current={day === now ? "date" : undefined}
              disabled={!isWithin(day, min, max)}
              onpointerenter={() => (hovered = day)}
              onclick={() => pick(day)}>
              {Number(day.slice(8))}
            </button>
          {/each}
        </div>
      {/key}
    {:else if view === "years"}
      <div
        use:centre
        class="relative grid h-full grid-cols-4 content-start gap-1 overflow-y-auto"
        in:scale={{ start: 0.94, duration: reduced ? 0 : 200 }}>
        {#each years as option (option)}
          <button
            type="button"
            class="choice h-11"
            aria-pressed={option === year}
            onclick={() => {
              month = `${option}${month.slice(4)}`;
              view = "months";
            }}>
            {option}
          </button>
        {/each}
      </div>
    {:else}
      <div
        class="grid grid-cols-3 gap-1.5"
        in:scale={{ start: 0.94, duration: reduced ? 0 : 200 }}>
        {#each months as option (option)}
          <button
            type="button"
            class="choice h-15.5"
            aria-pressed={option === month}
            disabled={!hasDay(option)}
            onclick={() => show(option)}>
            {formatDate(option, { month: "long" })}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .calendar {
    width: 18rem;
    user-select: none;
  }

  button {
    transition:
      background-color 150ms,
      color 150ms;
  }

  button:disabled {
    cursor: default;
  }

  .head {
    height: 2.5rem;
    border-radius: 10px;
  }

  .head:disabled {
    opacity: 0.3;
  }

  .choice {
    border-radius: 11px;
    font-weight: 600;
  }

  .day {
    position: relative;
    isolation: isolate;
    height: 2.375rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .day::before {
    content: "";
    position: absolute;
    z-index: -1;
    inset: 0 1.5px;
    border-radius: 11px;
    transition: background-color 120ms;
  }

  .day[aria-current]::after {
    content: "";
    position: absolute;
    bottom: 4px;
    left: calc(50% - 2px);
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--btn);
  }

  .outside {
    color: var(--dim);
  }

  :is(.day, .choice):disabled {
    color: color-mix(in srgb, var(--dim) 60%, transparent);
    font-weight: 400;
  }

  @media (hover: hover) {
    :is(.head, .choice):hover:not(:disabled),
    .day:hover:not(:disabled)::before {
      background: var(--surface-2-hover);
    }
  }

  .between::before,
  .between:hover:not(:disabled)::before {
    inset-inline: 0;
    border-radius: 0;
    background: color-mix(in srgb, var(--btn) 18%, transparent);
  }

  .picked,
  .choice[aria-pressed="true"] {
    color: var(--btn-fg);
  }

  .choice[aria-pressed="true"],
  .choice[aria-pressed="true"]:hover:not(:disabled),
  .picked::before,
  .picked:hover:not(:disabled)::before {
    background: var(--btn);
  }

  .picked[aria-current]::after {
    background: var(--btn-fg);
  }

  @media (prefers-reduced-motion: no-preference) {
    .picked::before {
      animation: pick 240ms var(--ease-pop);
    }
  }

  :global(.a11y-reduce-motion) .picked::before {
    animation: none;
  }

  @keyframes pick {
    from {
      scale: 0.6;
    }
  }
</style>
