<script lang="ts">
  // The longest and the shortest of a kind, each opening its page.
  let {
    items,
  }: {
    items: ({
      label: string;
      title: string;
      href: string;
      amount: string;
    } | null)[];
  } = $props();

  const known = $derived(items.filter((item) => item !== null));
</script>

{#if known.length > 0}
  <div class="mt-4 grid grid-cols-2 gap-5">
    {#each known as item (item.label)}
      <a href={item.href} class="group min-w-0">
        <span class="text-dim block text-sm">{item.label}</span>
        <span
          class="block truncate font-semibold underline-offset-4 group-hover:underline">
          {item.title}
        </span>
        <span class="text-soft block text-sm">{item.amount}</span>
      </a>
    {/each}
  </div>
{/if}
