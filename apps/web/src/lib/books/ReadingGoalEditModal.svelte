<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { keys } from "#lib/api/keys.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { ReadingGoalDto } from "#lib/api/generated/contracts.js";
  import { READING_GOAL_LIMITS } from "@loomkeep/shared/contracts";

  import { deleteReadingGoal, upsertReadingGoal } from "#lib/api/books.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { readingPace } from "#lib/books/reading-pace.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "../ui/Icon.svelte";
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

  // The V2 opens on a book a month, the goal most people start from.
  const FIRST_GOAL = 12;
  let draft = $state(
    goal?.target ? String(goal.target) : isUiV2() ? String(FIRST_GOAL) : "",
  );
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

  const removeMut = createApiMutation(() => ({
    mutate: () => deleteReadingGoal(year),
    onSuccess: () => {
      queryClient.setQueryData(
        keys.books.readingGoal(year),
        (old: ReadingGoalDto | undefined) => old && { ...old, target: 0 },
      );
      onclose();
    },
  }));

  const count = $derived(Math.floor(Number(draft)) || 0);
  const step = (by: number) =>
    (draft = String(
      Math.min(
        READING_GOAL_LIMITS.max,
        Math.max(READING_GOAL_LIMITS.min, count + by),
      ),
    ));

  const saving = $derived(saveMut.loading || removeMut.loading);
  const error = $derived(localError ?? saveMut.error ?? removeMut.error);
</script>

{#snippet stepper(by: 1 | -1, label: string)}
  <button
    type="button"
    class="bg-surface-2 grid h-12 w-12 shrink-0 place-items-center rounded-full transition-[background-color,scale] hover:bg-(--surface-2-hover) active:scale-95 disabled:pointer-events-none disabled:opacity-40"
    aria-label={label}
    disabled={by < 0
      ? count <= READING_GOAL_LIMITS.min
      : count >= READING_GOAL_LIMITS.max}
    onclick={() => step(by)}>
    <Icon name={by < 0 ? "minus" : "plus"} class="h-6 w-6" />
  </button>
{/snippet}

{#if isUiV2()}
  <Modal title={m.reading_goal_modal_title({ year })} {onclose}>
    <form
      id="reading-goal-form"
      class="flex flex-col gap-3"
      onsubmit={(e) => {
        e.preventDefault();
        save();
      }}>
      <div class="flex items-center justify-center gap-4">
        {@render stepper(-1, m.reading_goal_fewer())}
        <input
          type="number"
          name="target"
          inputmode="numeric"
          min={READING_GOAL_LIMITS.min}
          max={READING_GOAL_LIMITS.max}
          required
          aria-label={m.reading_goal_label()}
          class="number-big"
          bind:value={draft} />
        {@render stepper(1, m.reading_goal_more())}
      </div>
      <p class="text-soft min-h-6 text-center" aria-live="polite">
        {#if count > 0}{readingPace(count)}{/if}
        {#if goal && goal.completed > 0}
          {goal.completed === 1
            ? m.reading_goal_already_one()
            : m.reading_goal_already({ count: goal.completed })}
        {/if}
      </p>
      {#if error}
        <p class="text-danger text-center text-sm" role="alert">{error}</p>
      {/if}
    </form>
    {#snippet actions()}
      <div class="flex items-center justify-end gap-2">
        {#if goal?.target}
          <button
            type="button"
            class="btn-text mr-auto"
            disabled={saving}
            onclick={() => removeMut.mutate()}>
            {m.reading_goal_remove()}
          </button>
        {:else}
          <button type="button" class="btn btn-ghost" onclick={onclose}>
            {m.common_cancel()}
          </button>
        {/if}
        <button
          type="submit"
          form="reading-goal-form"
          class="btn btn-primary"
          disabled={saving}>
          <BusyLabel busy={saveMut.loading} busyLabel={m.common_save_loading()}>
            {m.common_save()}
          </BusyLabel>
        </button>
      </div>
    {/snippet}
  </Modal>
{:else}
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
{/if}
