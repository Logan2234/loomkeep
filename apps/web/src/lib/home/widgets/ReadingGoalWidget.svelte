<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getReadingGoal } from "#lib/api/books.js";
  import ReadingGoalEditModal from "#lib/books/ReadingGoalEditModal.svelte";
  import ReadingGoalGauge from "#lib/books/ReadingGoalGauge.svelte";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import BookShelf from "./BookShelf.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { size }: { size: BoxSize } = $props();

  const def = HOME_WIDGETS.readingGoal;
  const year = new Date().getFullYear();

  const goalQuery = createApiQuery(() => ({
    key: keys.books.readingGoal(year),
    fetch: () => getReadingGoal(year),
  }));
  const goal = $derived(goalQuery.data);
  let editing = $state(false);
  const SHELF_MAX = 24;

  const hasGoal = $derived(!!goal && goal.target > 0);
  const remaining = $derived(
    goal ? Math.max(0, goal.target - goal.completed) : 0,
  );

  // The gauge takes the room it's given: small beside the count in a short
  // widget, centred above it once the widget is tall.
  const body = $derived(bodyOf(size));
  const stacked = $derived(body.height >= 150);
  // Two columns leave room for the count, not the sentence under it.
  const wide = $derived(body.width >= 180);
  const gaugeSize = $derived(
    stacked
      ? Math.min(140, body.height - 70, body.width - 16)
      : Math.min(56, Math.max(36, body.height - 36)),
  );
</script>

<WidgetShell icon={def.icon} title={def.title()}>
  {#if goalQuery.error && !goal}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {goalQuery.error}
    </p>
  {:else if !goal}
    <div class="flex h-full items-center gap-3">
      <div class="skeleton h-10 w-10 shrink-0 rounded-full"></div>
      <div class="skeleton h-4 w-1/3 rounded"></div>
    </div>
  {:else if hasGoal && isUiV2()}
    <button
      type="button"
      class="group/goal flex h-full w-full flex-col text-left {stacked
        ? 'justify-center'
        : ''}"
      aria-label={m.common_edit()}
      onclick={() => (editing = true)}>
      <span class="block w-full">
        {#if goal.target <= SHELF_MAX}
          <BookShelf
            completed={goal.completed}
            target={goal.target}
            height={stacked ? Math.min(126, body.height - 84) : 48} />
        {:else}
          <ProgressBar
            value={(goal.completed / goal.target) * 100}
            label={m.reading_goal_title()}
            height="h-3"
            fillClass="bg-(--stat-books)" />
        {/if}
      </span>
      {#if stacked}
        <span class="mt-4 flex items-baseline gap-2">
          <b
            class="font-display group-hover/goal:text-accent text-[2.5rem] leading-10 font-extrabold transition-colors duration-150">
            {goal.completed}
          </b>
          <span class="text-[1.0625rem]">
            {(goal.completed > 1
              ? m.home_goal_noun_many
              : m.home_goal_noun_one)({ target: goal.target })}
          </span>
        </span>
        <span class="text-soft mt-1.5 block text-[0.9375rem]">
          {remaining > 0
            ? m.home_goal_left({ count: remaining, year })
            : m.reading_goal_reached()}
        </span>
      {:else}
        <span class="mt-2 block truncate text-[0.9375rem]">
          <b
            class="group-hover/goal:text-accent transition-colors duration-150">
            {(goal.completed > 1
              ? m.reading_goal_count_many
              : m.reading_goal_count_one)({
              completed: goal.completed,
              target: goal.target,
            })}
          </b>
          {#if wide}
            <span class="text-soft">
              {m.home_goal_year({ year })}
            </span>
          {/if}
        </span>
      {/if}
    </button>
  {:else if hasGoal}
    <button
      type="button"
      class="hover:bg-surface-2 -m-1 flex h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)] rounded-lg p-1 text-left transition-colors {stacked
        ? 'flex-col items-center justify-center gap-2 text-center'
        : 'items-center gap-3'}"
      aria-label={m.common_edit()}
      onclick={() => (editing = true)}>
      <ReadingGoalGauge
        completed={goal.completed}
        target={goal.target}
        size={gaugeSize} />
      <span class="min-w-0">
        <span class="timecode text-fg block text-lg font-semibold">
          {goal.completed} / {goal.target}
        </span>
        {#if wide}
          <span class="text-dim block text-xs">
            {remaining > 0
              ? m.reading_goal_remaining({
                  count: remaining,
                  noun: remaining > 1 ? m.common_books() : m.common_book(),
                  year,
                })
              : m.reading_goal_reached()}
          </span>
        {/if}
      </span>
    </button>
  {:else}
    <div class="flex h-full flex-col justify-center gap-2">
      <p class="text-dim text-sm">{m.reading_goal_cta({ year })}</p>
      <button
        type="button"
        class="btn btn-ghost w-fit gap-1.5"
        onclick={() => (editing = true)}>
        {m.reading_goal_cta_action()}
      </button>
    </div>
  {/if}
</WidgetShell>

{#if editing && goal}
  <ReadingGoalEditModal {year} {goal} onclose={() => (editing = false)} />
{/if}
