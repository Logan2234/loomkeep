<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Calendar from "./Calendar.svelte";
  import {
    addDays,
    datePlaceholder,
    type Day,
    isWithin,
    readDate,
    today,
    typeDate,
  } from "./calendar";
  import Dropdown from "./Dropdown.svelte";
  import { formatDate } from "./format";
  import Icon from "./Icon.svelte";

  // One day, typed or picked. A phone keeps its own wheel, and the V1 the
  // browser's field.
  let {
    value = $bindable(""),
    label,
    id,
    min,
    max,
    recent = false,
    disabled = false,
    class: cls = "",
    onchange,
  }: {
    value?: Day;
    /** The field's accessible name. */
    label: string;
    id?: string;
    min?: Day;
    max?: Day;
    /** Offers yesterday and today, for something that has just happened. */
    recent?: boolean;
    disabled?: boolean;
    class?: string;
    onchange?: (value: Day) => void;
  } = $props();

  const native = $derived(!isUiV2() || layout.compact);

  let box = $state<HTMLElement | null>(null);
  /** What is being typed, until the field is left. */
  let typed = $state<string | null>(null);
  const text = $derived(typed ?? (value ? formatDate(value) : ""));

  function commit(day: Day) {
    if (day === value) return;
    value = day;
    onchange?.(day);
  }

  function oninput(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const atEnd = input.selectionStart === input.value.length;
    typed = atEnd ? typeDate(input.value) : input.value;
    input.value = typed;
    const day = readDate(typed);
    if (day && isWithin(day, min, max)) commit(day);
  }

  function onblur() {
    if (typed === "") commit("");
    typed = null;
  }
</script>

{#if native}
  <input
    {id}
    type="date"
    class="input {cls}"
    aria-label={label}
    {min}
    {max}
    {disabled}
    bind:value
    onchange={() => onchange?.(value)} />
{:else}
  <div bind:this={box} class="relative {cls}">
    <input
      {id}
      class="input pr-11 tabular-nums"
      inputmode="numeric"
      autocomplete="off"
      aria-label={label}
      placeholder={datePlaceholder()}
      {disabled}
      value={text}
      {oninput}
      {onblur} />
    <Dropdown role="presentation" anchor={box} maxHeight={420}>
      {#snippet trigger({ open, toggle })}
        <button
          type="button"
          class="text-dim hover:bg-surface-2 hover:text-fg aria-expanded:bg-surface-2 aria-expanded:text-fg absolute inset-y-1.5 right-1.5 grid w-8 place-items-center rounded-lg transition-colors disabled:opacity-40"
          aria-label={m.common_date_open_calendar()}
          aria-haspopup="dialog"
          aria-expanded={open}
          {disabled}
          onclick={toggle}>
          <Icon name="calendar" class="h-4.5 w-4.5" />
        </button>
      {/snippet}
      {#snippet children({ close })}
        {@const pick = (day: Day) => {
          typed = null;
          commit(day);
          close();
        }}
        <div class="overflow-y-auto p-3" role="dialog" aria-label={label}>
          <Calendar autofocus from={value} {min} {max} onpick={pick} />
          {#if recent}
            <div class="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                class="btn btn-ghost min-h-10 text-sm"
                onclick={() => pick(addDays(today(), -1))}>
                {m.common_yesterday()}
              </button>
              <button
                type="button"
                class="btn btn-ghost min-h-10 text-sm"
                onclick={() => pick(today())}>
                {m.common_today()}
              </button>
            </div>
          {/if}
        </div>
      {/snippet}
    </Dropdown>
  </div>
{/if}
