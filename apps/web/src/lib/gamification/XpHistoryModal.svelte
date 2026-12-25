<script lang="ts">
  import { DAY_MS } from "#lib/ui/date.js";
  import { inView } from "#lib/actions/inView.js";
  import type { XpHistoryItemDto } from "#lib/api/generated/contracts.js";
  import { getXpHistory } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { formatDate, formatNumber, formatTime } from "#lib/ui/format.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    buildTimeline,
    chartBars,
    itemLabel,
    localDayKey,
    reasonIcon,
    runDescription,
    runLabel,
    type XpRun,
  } from "#lib/gamification/xp-history.js";
  import { levelProgress } from "@loomkeep/shared/rules";
  import { SvelteSet } from "svelte/reactivity";
  import { slide } from "svelte/transition";

  let { xp, onclose }: { xp: number; onclose: () => void } = $props();

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  const history = createPagedQuery(() => ({
    key: keys.gamification.xpHistory(),
    fetch: (page) => getXpHistory(page),
  }));

  const now = new Date();
  const today = localDayKey(now);
  const yesterday = localDayKey(new Date(now.getTime() - DAY_MS));

  const days = $derived(buildTimeline(history.data, xp));
  const bars = $derived(chartBars(days, today));
  const barScale = $derived(Math.max(1, ...bars.map((b) => Math.abs(b.net))));
  const chartNet = $derived(bars.reduce((sum, b) => sum + b.net, 0));
  const progress = $derived(levelProgress(xp));

  const expanded = new SvelteSet<string>();

  // The day a bar was clicked for, briefly highlighted once scrolled to.
  let focusedDay = $state<string | null>(null);
  let focusTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(focusTimer));

  function goToDay(day: string) {
    document.getElementById(dayAnchor(day))?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
    focusedDay = day;
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => (focusedDay = null), 1200);
  }

  const dayAnchor = (day: string) => `xp-history-${day}`;

  // Noon, so no timezone shift can move a "YYYY-MM-DD" onto its neighbour.
  const dayDate = (day: string, options: Intl.DateTimeFormatOptions) =>
    formatDate(day, options);

  function dayLabel(day: string): string {
    const date = dayDate(day, {
      weekday: v2 ? "long" : "short",
      day: "numeric",
      month: v2 ? "long" : "short",
    });
    const separator = v2 ? ", " : " · ";
    if (day === today) return `${m.common_today()}${separator}${date}`;
    if (day === yesterday) return `${m.common_yesterday()}${separator}${date}`;
    return date;
  }

  const signed = (n: number) =>
    `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatNumber(Math.abs(n))}`;

  const amountClass = (n: number) => (n < 0 ? "text-danger" : "text-accent");

  const barTooltip = (day: string, net: number) =>
    `${dayLabel(day)}\n${signed(net)} XP`;

  // A taken-back line says when it had been earned; any other, its time.
  const itemWhen = (item: XpHistoryItemDto) =>
    item.earnedAt
      ? m.gamification_xp_history_earned_on({
          date: dayDate(localDayKey(new Date(item.earnedAt)), {
            day: "numeric",
            month: "short",
          }),
        })
      : formatTime(item.at);

  const iconClass = (run: XpRun) =>
    run.revoked
      ? "border-danger text-danger border border-dashed"
      : run.reason === "ACHIEVEMENT_UNLOCKED"
        ? "bg-accent/15 text-accent v2:bg-transparent v2:text-soft"
        : "bg-surface-2 v2:bg-transparent v2:text-soft";

  const toggle = (key: string) =>
    expanded.has(key) ? expanded.delete(key) : expanded.add(key);
</script>

<Modal
  title={m.gamification_xp_history_title()}
  description={m.gamification_xp_history_summary({
    xp: formatNumber(xp),
    level: progress.level,
    toNext: formatNumber(progress.xpToNext),
    next: progress.level + 1,
  })}
  {onclose}>
  <figure class="mb-2" aria-label={m.gamification_xp_history_chart_label()}>
    <div class="grid h-24 grid-cols-14 gap-1">
      {#each bars as bar (bar.day)}
        <Tooltip text={barTooltip(bar.day, bar.net)} class="flex h-full">
          <button
            type="button"
            class="group enabled:hover:bg-surface-2/60 flex w-full flex-col rounded-sm transition-colors duration-150 disabled:cursor-default"
            aria-label={barTooltip(bar.day, bar.net)}
            disabled={bar.net === 0 && !bar.levelUp}
            onclick={() => goToDay(bar.day)}>
            <span class="flex flex-3 flex-col items-center justify-end gap-0.5">
              {#if bar.levelUp && !v2}
                <Icon name="chevron-up" class="text-accent h-3 w-3 shrink-0" />
              {/if}
              {#if bar.net > 0}
                <span
                  class="w-full rounded-t-sm transition-[filter] duration-150 group-hover:brightness-125 {bar.day ===
                    today && !v2
                    ? 'bg-accent'
                    : bar.levelUp
                      ? 'bg-accent/60 v2:bg-btn'
                      : 'bg-dim/40 v2:bg-surface-2-hover'}"
                  style:height={`${(bar.net / barScale) * 100}%`}></span>
              {/if}
            </span>
            <span class="border-border flex w-full flex-1 items-start border-t">
              {#if bar.net < 0}
                <span
                  class="bg-danger w-full rounded-b-sm transition-[filter] duration-150 group-hover:brightness-125"
                  style:height={`${(-bar.net / barScale) * 100}%`}></span>
              {/if}
            </span>
          </button>
        </Tooltip>
      {/each}
    </div>
    <figcaption
      class="timecode text-micro v2:text-soft v2:-mt-4 v2:text-left v2:text-sm mt-1 text-right">
      {m.gamification_xp_history_chart_caption({ net: signed(chartNet) })}
      {#if v2}{m.gamification_xp_history_chart_legend()}{/if}
    </figcaption>
  </figure>

  {#if history.loading}
    <p class="text-dim py-6 text-center text-sm">{m.common_loading()}</p>
  {:else if history.error}
    <p class="text-danger py-6 text-center text-sm">{history.error}</p>
  {:else if days.length === 0}
    <p class="text-dim py-6 text-center text-sm">
      {m.gamification_xp_history_empty()}
    </p>
  {:else}
    {#each days as day (day.day)}
      <!-- Each day's band sticks while its own lines scroll by, so the day is
           never ambiguous — and reads apart from the thin level marks. -->
      <section
        id={dayAnchor(day.day)}
        class="pt-5 first:pt-1"
        aria-label={dayLabel(day.day)}>
        <div
          class="bg-surface-2 v2:rounded-none v2:bg-surface v2:px-0 v2:pb-1 sticky top-0 z-10 flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 transition-shadow duration-500 ring-inset {focusedDay ===
          day.day
            ? 'ring-accent ring-1'
            : 'ring-0 ring-transparent'}">
          <h4
            class="timecode v2:text-fg v2:text-base v2:font-semibold v2:tracking-normal v2:first-letter:uppercase v2:normal-case text-[0.7rem] tracking-widest uppercase">
            {dayLabel(day.day)}
          </h4>
          <span
            class="timecode v2:font-normal text-sm font-bold {v2 && day.net >= 0
              ? 'v2:text-soft'
              : amountClass(day.net)}">
            {signed(day.net)}{v2 ? " XP" : ""}
          </span>
        </div>

        <ul>
          {#each day.segments as segment (segment.key)}
            {#if segment.kind === "level"}
              <li
                class="timecode v2:min-h-13 v2:gap-3 v2:text-base v2:font-semibold v2:normal-case flex items-center gap-2 py-2 text-xs uppercase {segment.up
                  ? 'text-accent'
                  : 'text-danger'}">
                <Icon
                  name={!segment.up
                    ? "chevron-down"
                    : v2
                      ? "sparkles"
                      : "chevron-up"}
                  class="v2:mx-1.5 v2:h-5 v2:w-5 h-3.5 w-3.5" />
                {segment.up
                  ? m.gamification_xp_history_level_up({ level: segment.level })
                  : m.gamification_xp_history_level_down({
                      level: segment.level,
                    })}
                <span
                  class="v2:hidden h-px flex-1 {segment.up
                    ? 'bg-accent/40'
                    : 'bg-danger/40'}"></span>
              </li>
            {:else}
              {@const run = segment}
              {@const single = run.items.length === 1 ? run.items[0] : null}
              {@const isOpen = expanded.has(run.key)}
              <li>
                {#snippet row()}
                  <span
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg {iconClass(
                      run,
                    )}">
                    <Icon
                      name={reasonIcon(run.reason)}
                      class="v2:h-5 v2:w-5 h-4 w-4" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block font-semibold">{runLabel(run)}</span>
                    <span
                      class="text-dim v2:text-soft v2:text-sm block truncate text-xs">
                      {runDescription(run)}
                    </span>
                  </span>
                  <span
                    class="timecode v2:text-base v2:font-semibold text-sm {amountClass(
                      run.total,
                    )}">
                    {signed(run.total)}
                  </span>
                {/snippet}

                {#if single?.href}
                  <a
                    href={single.href}
                    class="hover:bg-surface-2/60 -mx-2 flex min-h-13 items-center gap-3 rounded-lg px-2 py-2 pr-9 transition-colors duration-150"
                    onclick={onclose}>
                    {@render row()}
                  </a>
                {:else if single}
                  <div class="flex min-h-13 items-center gap-3 py-2 pr-7">
                    {@render row()}
                  </div>
                {:else}
                  <button
                    type="button"
                    class="hover:bg-surface-2/60 -mx-2 flex min-h-13 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-150"
                    aria-expanded={isOpen}
                    onclick={() => toggle(run.key)}>
                    {@render row()}
                    <Icon
                      name="chevron-down"
                      class="text-dim h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none {isOpen
                        ? 'rotate-180'
                        : ''}" />
                  </button>
                  {#if isOpen}
                    <ul
                      transition:slide={{ duration: reduced ? 0 : 200 }}
                      class="border-border timecode mb-2 ml-11 flex flex-col gap-1 border-l pl-3 text-xs">
                      {#each run.items as item, index (index)}
                        <li class="flex items-baseline justify-between gap-3">
                          {#if item.href}
                            <a
                              href={item.href}
                              class="text-fg hover:text-accent min-w-0 truncate transition-colors duration-150"
                              onclick={onclose}>
                              {itemLabel(item)}
                            </a>
                          {:else}
                            <span class="min-w-0 truncate">
                              {itemLabel(item)}
                            </span>
                          {/if}
                          <span class="flex shrink-0 gap-2">
                            <span class="text-dim">{itemWhen(item)}</span>
                            <span class={amountClass(item.amount)}>
                              {signed(item.amount)}
                            </span>
                          </span>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                {/if}
              </li>
            {/if}
          {/each}
        </ul>
      </section>
    {/each}

    {#if history.hasNextPage}
      <div
        use:inView={{
          onEnter: () => history.fetchNextPage(),
          rootMargin: "200px",
        }}
        class="text-dim py-4 text-center text-xs">
        {#if history.isFetchingNextPage}{m.common_loading()}{/if}
      </div>
    {/if}
  {/if}
</Modal>
