<script lang="ts">
  import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { localDateInput } from "#lib/ui/date.js";
  import DateField from "#lib/ui/DateField.svelte";
  import { DATE_MEDIUM_OPTIONS, formatDate } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import TrackingRow from "#lib/work/stage/TrackingRow.svelte";
  import { slide } from "svelte/transition";
  import { pastViewings } from "./viewings";

  // Every time the title was seen to the end, a series' rewatch under way on
  // top; a past rewatch can be added, and each one removed.
  let {
    entry,
    isMovie,
    now,
    disabled,
    onAdd,
    onRemove,
  }: {
    entry: Pick<
      LibraryEntryDto,
      | "firstFinishedAt"
      | "replays"
      | "timesSeen"
      | "rewatching"
      | "rewatchStartedAt"
    >;
    isMovie: boolean;
    now: Date;
    disabled: boolean;
    /** Null: nobody remembers when. */
    onAdd: (finishedAt: string | null) => void;
    onRemove: (id: string) => void;
  } = $props();

  const SHOWN = 3;
  const reduced = prefersReducedMotion();
  const dateId = $props.id();

  let unfolded = $state(false);
  let adding = $state(false);
  let day = $state("");

  const viewings = $derived(pastViewings(entry));
  // Folding a single line would take as much room as the line.
  const folded = $derived(!unfolded && viewings.length > SHOWN + 1);
  const date = (iso: string) => formatDate(iso, DATE_MEDIUM_OPTIONS);

  function add(finishedAt: string | null) {
    onAdd(finishedAt);
    adding = false;
    day = "";
  }
</script>

{#snippet line(icon: "refresh" | "check", title: string, detail: string | null)}
  <Icon
    name={icon}
    class="h-5 w-5 shrink-0 {icon === 'refresh'
      ? 'text-accent'
      : 'text-dim'}" />
  <span class="min-w-0 flex-1">
    <span class="block truncate font-semibold">{title}</span>
    {#if detail}
      <span class="text-soft block truncate text-sm">{detail}</span>
    {/if}
  </span>
{/snippet}

<div class="mt-4 mb-2 flex items-baseline gap-2">
  <h3 class="font-semibold">{m.media_viewings()}</h3>
  <span class="text-dim text-sm">{entry.timesSeen}</span>
  {#if folded}
    <button
      type="button"
      class="link-accent ml-auto text-sm"
      onclick={() => (unfolded = true)}>
      {m.common_view_all()}
    </button>
  {/if}
</div>
<div class="bg-surface rounded-2xl p-1">
  <ul>
    {#if entry.rewatching && !isMovie}
      <li class="flex min-h-12.5 items-center gap-3 px-3 py-1">
        {@render line(
          "refresh",
          m.media_status_rewatching(),
          entry.rewatchStartedAt &&
            m.media_viewing_since({ date: date(entry.rewatchStartedAt) }),
        )}
      </li>
    {/if}
    {#each folded ? viewings.slice(0, SHOWN) : viewings as viewing (viewing.id)}
      <li
        class="flex min-h-12.5 items-center gap-3 py-1 pr-1 pl-3"
        transition:slide={{ duration: reduced ? 0 : 200 }}>
        {@render line(
          "check",
          viewing.at ? date(viewing.at) : m.media_viewing_undated(),
          viewing.first ? m.media_viewing_first() : m.media_viewing_rewatch(),
        )}
        {#if viewing.removable}
          <button
            type="button"
            class="btn-icon text-dim hover:text-fg"
            aria-label={m.media_delete_rewatch()}
            title={m.media_delete_rewatch()}
            {disabled}
            onclick={() => onRemove(viewing.id)}>
            <Icon name="x" class="h-4 w-4" />
          </button>
        {/if}
      </li>
    {/each}
  </ul>
  <TrackingRow
    class="w-full"
    icon="plus"
    title={m.media_rewatch_add_past()}
    quiet
    chevron={false}
    aria-expanded={adding}
    onclick={() => (adding = !adding)} />
  {#if adding}
    <div
      class="flex flex-col gap-2 px-3 pt-1 pb-3"
      transition:slide={{ duration: reduced ? 0 : 200 }}>
      <label class="text-sm font-semibold" for={dateId}>
        {m.media_rewatch_past_date()}
      </label>
      <DateField
        id={dateId}
        label={m.media_rewatch_past_date()}
        max={localDateInput(now)}
        bind:value={day} />
      <!-- Midday: the same day in every time zone it may be read from. -->
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="btn btn-primary btn-sm"
          disabled={disabled || !day}
          onclick={() => add(new Date(`${day}T12:00:00`).toISOString())}>
          {m.common_add()}
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          {disabled}
          onclick={() => add(null)}>
          {m.media_rewatch_past_unknown()}
        </button>
      </div>
    </div>
  {/if}
</div>
