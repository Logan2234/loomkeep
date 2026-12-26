<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { keys } from "#lib/api/keys.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { ReadingGoalDto } from "#lib/api/generated/contracts.js";
  import { READING_GOAL_LIMITS } from "@loomkeep/shared/contracts";

  import { upsertReadingGoal } from "#lib/api/books.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import Modal from "../ui/Modal.svelte";

  let {
    year,
    goal,
    onclose,
  }: {
    year: number;
    goal: ReadingGoalDto | null;
    onclose: () => void;
  } = $props();

  let draft = $state(goal?.target ? String(goal.target) : "");
  let localError = $state<string | null>(null);

  const queryClient = useQueryClient();
  const saveMut = createApiMutation(() => ({
    mutate: (target: number) => upsertReadingGoal({ year, target }),
    onSuccess: (goal) => {
      queryClient.setQueryData(keys.books.readingGoal(year), goal);
      onclose();
    },
  }));

  function save() {
    const target = Number(draft);
    if (!Number.isInteger(target) || target < 1) {
      localError = m.reading_goal_invalid();
      return;
    }
    localError = null;
    saveMut.mutate(target);
  }

  const saving = $derived(saveMut.loading);
  const error = $derived(localError ?? saveMut.error);
</script>

<Modal title={m.reading_goal_modal_title({ year })} {onclose}>
  <!-- The submit button lives in the pinned footer, outside this form —
       `form="…"` is what still submits it from there. -->
  <form
    id="reading-goal-form"
    class="flex flex-col gap-3"
    onsubmit={(e) => {
      e.preventDefault();
      void save();
    }}>
    <label class="flex flex-col gap-1.5 text-sm" for="reading-goal-target">
      {m.reading_goal_label()}
      <input
        id="reading-goal-target"
        type="number"
        name="target"
        min={READING_GOAL_LIMITS.min}
        max={READING_GOAL_LIMITS.max}
        required
        class="input"
        bind:value={draft} />
    </label>
    {#if error}
      <p class="text-danger text-xs">{error}</p>
    {/if}
  </form>

  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button type="button" class="btn btn-ghost" onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        class="btn btn-primary"
        disabled={saving}
        type="submit"
        form="reading-goal-form">
        <BusyLabel busy={saving} busyLabel={m.common_save_loading()}>
          {m.common_save()}
        </BusyLabel>
      </button>
    </div>
  {/snippet}
</Modal>
