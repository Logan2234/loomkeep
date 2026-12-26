<script lang="ts">
  // A key to press, as it sits on a keyboard.
  let {
    label,
    lit = false,
    down = false,
  }: {
    label: string;
    lit?: boolean;
    /** Held on the real keyboard: it goes down with it. */
    down?: boolean;
  } = $props();
</script>

<kbd
  class="inline-grid h-7.5 min-w-7.5 place-items-center rounded-lg px-2 font-sans! text-sm font-semibold whitespace-nowrap shadow-[0_2px_0_color-mix(in_srgb,#000_38%,transparent),inset_0_1px_0_color-mix(in_srgb,#fff_8%,transparent)] transition-[background-color,color,translate,box-shadow] duration-150 motion-reduce:transition-none {lit
    ? 'bg-btn text-btn-fg translate-y-px'
    : 'bg-surface-2 text-fg'} {down
    ? 'translate-y-0.5! shadow-none! duration-75'
    : ''}">
  {label}
</kbd>
