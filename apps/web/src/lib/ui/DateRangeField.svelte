<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Calendar from "./Calendar.svelte";
  import { addDays, type Day, today } from "./calendar";
  import Dropdown from "./Dropdown.svelte";
  import { DATE_MEDIUM_OPTIONS, formatDate } from "./format";
  import Icon from "./Icon.svelte";

  // A period in one calendar, beside the other filters: one click for its
  // first day, one for its last.
  let {
    from,
    to,
    emptyLabel,
    onchange,
  }: {
    from: Day;
    to: Day;
    /** What it says while no day is picked. */
    emptyLabel: string;
    onchange: (from: Day, to: Day) => void;
  } = $props();

  const now = today();
  const SHORTCUTS = [
    { label: m.admin_security_seven_days(), from: addDays(now, -6) },
    { label: m.admin_invitations_validity_30(), from: addDays(now, -29) },
    {
      label: m.gamification_leaderboard_period_year(),
      from: `${now.slice(0, 4)}-01-01`,
    },
  ];

  /** The first end, while the second one is still to pick. */
  let start = $state<Day | null>(null);

  const write = (day: Day) => formatDate(day, DATE_MEDIUM_OPTIONS);
  const text = $derived(
    from && to
      ? m.common_date_range({ from: write(from), to: write(to) })
      : from
        ? m.common_date_since({ date: write(from) })
        : to
          ? m.common_date_until({ date: write(to) })
          : emptyLabel,
  );

  function pick(day: Day, close: () => void) {
    if (!start) {
      start = day;
      return;
    }
    const [first, last] = [start, day].sort();
    onchange(first, last);
    close();
  }
</script>

<Dropdown role="presentation" maxHeight={420}>
  {#snippet trigger({ open, toggle })}
    <button
      type="button"
      class="btn btn-ghost min-h-10.5 px-3.5 text-sm whitespace-nowrap"
      aria-haspopup="dialog"
      aria-expanded={open}
      onclick={(event) => {
        start = null;
        toggle(event);
      }}>
      <Icon name="calendar" class="h-4 w-4" />
      {text}
    </button>
  {/snippet}
  {#snippet children({ close })}
    <div class="overflow-y-auto p-3" role="dialog" aria-label={emptyLabel}>
      <Calendar
        autofocus
        range
        from={start ?? from}
        to={start ? "" : to}
        max={now}
        onpick={(day) => pick(day, close)} />
      <div class="mt-2 flex gap-2">
        {#each SHORTCUTS as shortcut (shortcut.from)}
          <button
            type="button"
            class="btn btn-ghost min-h-10 flex-auto px-2 text-sm whitespace-nowrap"
            onclick={() => {
              onchange(shortcut.from, now);
              close();
            }}>
            {shortcut.label}
          </button>
        {/each}
      </div>
      {#if from || to}
        <button
          type="button"
          class="btn btn-ghost mt-2 min-h-10 w-full text-sm"
          onclick={() => {
            onchange("", "");
            close();
          }}>
          {m.common_clear()}
        </button>
      {/if}
    </div>
  {/snippet}
</Dropdown>
