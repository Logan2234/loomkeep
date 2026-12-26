<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import {
    type DatePart,
    dateParts,
    type Day,
    dayFrom,
    isWithin,
    PART_LENGTH,
    PART_PLACEHOLDER,
  } from "./calendar";
  import DigitBoxes, { type DigitBox } from "./DigitBoxes.svelte";

  // A date one knows by heart is typed, not looked for in a calendar.
  let {
    value = $bindable(""),
    invalid = $bindable(false),
    id,
    label,
    max,
    describedBy,
    onchange,
  }: {
    value?: Day;
    /** Whether what is written can't be saved: the caller says it. */
    invalid?: boolean;
    id?: string;
    label: string;
    max?: Day;
    describedBy?: string;
    onchange?: (value: Day) => void;
  } = $props();

  const BOXES: Record<DatePart, Omit<DigitBox, "length">> = {
    day: {
      label: m.common_day(),
      placeholder: PART_PLACEHOLDER.day(),
      largestStart: 3,
      autocomplete: "bday-day",
      width: "w-14",
    },
    month: {
      label: m.common_month(),
      placeholder: PART_PLACEHOLDER.month(),
      largestStart: 1,
      autocomplete: "bday-month",
      width: "w-14",
    },
    year: {
      label: m.common_year(),
      placeholder: PART_PLACEHOLDER.year(),
      autocomplete: "bday-year",
      width: "w-20",
    },
  };
  const parts = dateParts();
  const boxes = parts.map((part) => ({
    ...BOXES[part],
    length: PART_LENGTH[part],
  }));

  const [year = "", month = "", day = ""] = value.split("-");
  const written = { day, month, year };
  let values = $state(parts.map((part) => written[part]));

  const isEmpty = $derived(values.every((text) => !text));
  const isComplete = $derived(
    values.every((text, i) => text.length === boxes[i].length),
  );

  function read(): Day | null {
    const typed = dayFrom(
      Object.fromEntries(parts.map((part, i) => [part, values[i]])) as Record<
        DatePart,
        string
      >,
    );
    return typed && isWithin(typed, undefined, max) ? typed : null;
  }

  function commit(next: Day) {
    if (next === value) return;
    value = next;
    onchange?.(next);
  }

  function oninput() {
    const typed = read();
    invalid = isComplete && !typed;
    if (isComplete && typed) commit(typed);
  }

  function onfocusout(event: FocusEvent & { currentTarget: HTMLElement }) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    if (isEmpty) commit("");
    invalid = !isEmpty && !read();
  }
</script>

<div role="group" aria-label={label} class="flex gap-2" {onfocusout}>
  <DigitBoxes {boxes} bind:values {id} {describedBy} {invalid} {oninput} />
</div>
