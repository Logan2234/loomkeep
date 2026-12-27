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
  class="text-fg mb-4 flex items-center gap-2.5 font-sans text-lg font-semibold tracking-normal normal-case {className}">
  {label}
  {#if badge}
    <span
      class="text-soft rounded bg-transparent px-0 py-0.5 text-[0.9375rem] font-normal tracking-normal normal-case">
      {badge}
    </span>
  {/if}
</p>
