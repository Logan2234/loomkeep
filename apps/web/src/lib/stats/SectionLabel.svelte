<script lang="ts">
  let {
    label,
    badge,
    class: className = "",
  }: {
    label: string;
    badge?: string;
    class?: string;
  } = $props();
</script>

<p
  class="text-dim v2:text-fg v2:font-sans v2:text-lg v2:font-semibold v2:tracking-normal v2:normal-case mb-4 flex items-center gap-2.5 font-mono text-[0.6875rem] tracking-[0.16em] uppercase {className}">
  {label}
  {#if badge}
    <span
      class="bg-surface-2 v2:text-soft v2:bg-transparent v2:px-0 v2:text-[0.9375rem] v2:font-normal rounded px-1.5 py-0.5 tracking-normal normal-case">
      {badge}
    </span>
  {/if}
  <span class="border-border v2:hidden flex-1 border-t" aria-hidden="true"
  ></span>
</p>
