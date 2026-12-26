<script lang="ts">
  // A key to press, as it sits on a keyboard.
  let { label, lit = false }: { label: string; lit?: boolean } = $props();
</script>

<kbd
  class="inline-grid h-7.5 min-w-7.5 place-items-center rounded-lg px-2 font-sans! text-sm font-semibold whitespace-nowrap shadow-[0_2px_0_color-mix(in_srgb,#000_38%,transparent),inset_0_1px_0_color-mix(in_srgb,#fff_8%,transparent)] transition-[background-color,color,translate] duration-150 motion-reduce:transition-none {lit
    ? 'bg-btn text-btn-fg translate-y-px'
    : 'bg-surface-2 text-fg'}">
  {label}
</kbd>
