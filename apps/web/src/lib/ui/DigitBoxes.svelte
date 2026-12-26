<script lang="ts" module>
  export interface DigitBox {
    label: string;
    length: number;
    placeholder?: string;
    /** The largest first digit that can take a second one: a 7 is a whole day. */
    largestStart?: number;
    autocomplete?: "bday-day" | "bday-month" | "bday-year";
    /** Tailwind width of the box. */
    width: string;
  }
</script>

<script lang="ts">
  // Numbers typed one after the other: a full box moves on to the next, and
  // erasing in an empty one goes back.
  let {
    boxes,
    values = $bindable(),
    id,
    separator,
    describedBy,
    invalid = false,
    disabled = false,
    oninput,
  }: {
    boxes: DigitBox[];
    /** One text per box, in the same order. */
    values: string[];
    /** The first box's, for a label. */
    id?: string;
    separator?: string;
    describedBy?: string;
    invalid?: boolean;
    disabled?: boolean;
    oninput?: () => void;
  } = $props();

  const inputs = $state<HTMLInputElement[]>([]);

  function fill(index: number, text: string, pasted: boolean) {
    const { length, largestStart } = boxes[index];
    const digits = text.replace(/\D/g, "");
    const next = boxes[index + 1];
    let own = digits.slice(0, length);
    const isOver =
      own !== "" &&
      own.length < length &&
      length === 2 &&
      (/\d\D/.test(text) || Number(own[0]) > (largestStart ?? 9));
    if (isOver) own = own.padStart(length, "0");
    values[index] = own;
    inputs[index].value = own;

    if (!next || own.length < length) return;
    inputs[index + 1].focus();
    const rest = digits.slice(length);
    if (rest && (pasted || !values[index + 1])) fill(index + 1, rest, pasted);
    else inputs[index + 1].select();
  }

  function onkeydown(event: KeyboardEvent, index: number) {
    if (event.key !== "Backspace" || values[index] || index === 0) return;
    event.preventDefault();
    const previous = inputs[index - 1];
    previous.focus();
    previous.setSelectionRange(previous.value.length, previous.value.length);
  }
</script>

{#each boxes as box, index (box.label)}
  {#if separator && index > 0}
    <span class="text-dim" aria-hidden="true">{separator}</span>
  {/if}
  <input
    bind:this={inputs[index]}
    id={index === 0 ? id : undefined}
    class="input px-1 text-center tabular-nums {box.width}"
    inputmode="numeric"
    autocomplete={box.autocomplete ?? "off"}
    placeholder={box.placeholder}
    aria-label={box.label}
    aria-describedby={describedBy}
    aria-invalid={invalid || undefined}
    {disabled}
    value={values[index]}
    onfocus={(event) => event.currentTarget.select()}
    onkeydown={(event) => onkeydown(event, index)}
    oninput={(event) => {
      fill(
        index,
        event.currentTarget.value,
        (event as Event as InputEvent).inputType === "insertFromPaste",
      );
      oninput?.();
    }} />
{/each}
