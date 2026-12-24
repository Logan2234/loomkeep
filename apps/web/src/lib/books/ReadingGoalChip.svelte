<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getReadingGoal } from "#lib/api/books.js";
  import { m } from "#lib/paraglide/messages.js";
  import ReadingGoalEditModal from "./ReadingGoalEditModal.svelte";
  import ReadingGoalGauge from "./ReadingGoalGauge.svelte";

  const year = new Date().getFullYear();

  const goalQuery = createApiQuery(() => ({
    key: keys.books.readingGoal(year),
    fetch: () => getReadingGoal(year),
  }));
  const goal = $derived(goalQuery.data);
  let editing = $state(false);

  const hasGoal = $derived(!!goal && goal.target > 0);
</script>

{#if goal}
  <button
    type="button"
    class="chip inline-flex items-center gap-2"
    onclick={() => (editing = true)}>
    {#if hasGoal}
      <ReadingGoalGauge completed={goal.completed} target={goal.target} />
      <span class="timecode text-fg font-semibold">
        {goal.completed} / {goal.target}
      </span>
    {:else}
      {m.reading_goal_title()}
    {/if}
  </button>

  {#if editing}
    <ReadingGoalEditModal {year} {goal} onclose={() => (editing = false)} />
  {/if}
{/if}
