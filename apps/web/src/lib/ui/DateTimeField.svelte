<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Calendar from "./Calendar.svelte";
  import { datePlaceholder, type Day, today } from "./calendar";
  import DigitBoxes from "./DigitBoxes.svelte";
  import Dropdown from "./Dropdown.svelte";
  import { DATETIME_NUMERIC_OPTIONS, formatDate } from "./format";
  import Icon from "./Icon.svelte";

  // A day and an hour, "2026-12-26T09:00" in the reader's own time. A phone
  // keeps its wheel, and the V1 the browser's field.
  let {
    value = $bindable(""),
    label,
    id,
    class: cls = "",
  }: {
    value?: string;
    label: string;
    id?: string;
    class?: string;
  } = $props();

  const DEFAULT_TIME = "09:00";
  const native = $derived(!isUiV2() || layout.compact);

  const day = $derived(value.slice(0, 10));
  let time = $state((value.slice(11, 16) || DEFAULT_TIME).split(":"));

  const atMost = (text: string, largest: number) =>
    String(Math.min(largest, Number(text) || 0)).padStart(2, "0");

  function write(next: Day) {
    value = `${next}T${atMost(time[0], 23)}:${atMost(time[1], 59)}`;
  }

  function open(toggle: (event: Event) => void, event: Event) {
    time = (value.slice(11, 16) || DEFAULT_TIME).split(":");
    toggle(event);
  }
</script>

{#if native}
  <input
    {id}
    type="datetime-local"
    class="input {cls}"
    aria-label={label}
    bind:value />
{:else}
  <Dropdown role="presentation" maxHeight={420}>
    {#snippet trigger({ open: isOpen, toggle })}
      <button
        {id}
        type="button"
        class="input flex items-center justify-between gap-2 text-left tabular-nums {cls}"
        aria-label={value
          ? `${label}, ${formatDate(new Date(value), DATETIME_NUMERIC_OPTIONS)}`
          : label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onclick={(event) => open(toggle, event)}>
        <span class={value ? "" : "text-dim"}>
          {value
            ? formatDate(new Date(value), DATETIME_NUMERIC_OPTIONS)
            : datePlaceholder()}
        </span>
        <Icon name="calendar" class="text-dim h-4.5 w-4.5 shrink-0" />
      </button>
    {/snippet}
    {#snippet children({ close })}
      <div class="overflow-y-auto p-3" role="dialog" aria-label={label}>
        <Calendar autofocus from={day} onpick={write} />
        <div class="mt-2 flex items-center gap-1.5">
          <DigitBoxes
            boxes={[
              {
                label: m.session_duration_hours(),
                length: 2,
                largestStart: 2,
                width: "w-12",
              },
              {
                label: m.session_duration_minutes(),
                length: 2,
                largestStart: 5,
                width: "w-12",
              },
            ]}
            bind:values={time}
            separator=":"
            oninput={() => write(day || today())} />
          <span class="flex-1"></span>
          {#if value}
            <button
              type="button"
              class="btn btn-ghost min-h-10 px-3 text-sm"
              onclick={() => {
                value = "";
                close();
              }}>
              {m.common_clear()}
            </button>
          {/if}
          <button
            type="button"
            class="btn btn-primary min-h-10 px-3 text-sm"
            onclick={() => {
              write(day || today());
              close();
            }}>
            {m.common_ok()}
          </button>
        </div>
      </div>
    {/snippet}
  </Dropdown>
{/if}
