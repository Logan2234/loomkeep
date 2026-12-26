<script lang="ts" generics="T extends string">
  // Segmented status picker shared by books and games (media's status is
  // server-derived, not user-selectable this way).
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { createSlidingMark } from "#lib/ui/sliding-mark.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  let {
    statuses,
    current,
    disabled,
    meta,
    desc,
    activeClass,
    dot,
    onSelect,
  }: {
    statuses: T[];
    current: T;
    disabled: boolean;
    meta: Record<T, { label: string }>;
    desc: Record<T, string>;
    activeClass: Record<T, string>;
    // Optional per-value swatch color (CSS color), e.g. a domain's stat hue.
    // Absent by default — existing status pickers render no dot.
    dot?: Record<T, string>;
    onSelect: (status: T) => void;
  } = $props();

  const v2 = isUiV2();
  let group = $state<HTMLElement | null>(null);
  const buttons = $state<Record<string, HTMLButtonElement | null>>({});
  // The V2's one mark, which takes the colour of the status it slides to.
  const mark = createSlidingMark(
    () => (v2 ? group : null),
    () => buttons[current],
  );
</script>

<div
  bind:this={group}
  class="v2:relative border-border bg-surface-2 v2:border-transparent v2:bg-hover grid gap-1 rounded-xl border p-1"
  style="grid-template-columns: repeat({statuses.length}, minmax(0, 1fr));"
  role="group"
  aria-label={m.common_status()}>
  {#if mark.place}
    <span
      aria-hidden="true"
      class="absolute inset-y-1 left-0 rounded-lg {activeClass[
        current
      ]} {mark.animate
        ? 'transition-[translate,width,background-color] duration-280 ease-out'
        : ''}"
      style:width={`${mark.place.width}px`}
      style:translate={`${mark.place.left}px`}></span>
  {/if}
  {#each statuses as status (status)}
    <button
      bind:this={buttons[status]}
      type="button"
      aria-pressed={current === status}
      {disabled}
      title={desc[status]}
      class="inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors disabled:cursor-default disabled:opacity-40 {current ===
      status
        ? activeClass[status]
        : 'text-dim hover:text-fg'} v2:relative"
      style:background-color={mark.place && current === status
        ? "transparent"
        : undefined}
      onclick={() => onSelect(status)}>
      {#if dot?.[status]}
        <span
          class="h-2 w-2 shrink-0 rounded-full"
          style="background:{dot[status]}"
          aria-hidden="true"></span>
      {/if}
      {meta[status].label}
    </button>
  {/each}
</div>
