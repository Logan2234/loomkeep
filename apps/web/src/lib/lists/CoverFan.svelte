<script lang="ts">
  import Icon from "../ui/Icon.svelte";

  // What a list holds, in a glance: its first covers, one behind the other.
  let { covers, title }: { covers: (string | null)[]; title: string } =
    $props();

  const SHOWN = 3;
  const shown = $derived(covers.filter((url) => url !== null).slice(0, SHOWN));
</script>

<span class="relative block h-13.5 w-17 shrink-0" {title}>
  {#each shown as url, i (url)}
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      class="absolute top-0 h-full w-9 rounded-md object-cover shadow-[0_0_0_2px_var(--surface)]"
      style:left={`${i}rem`}
      style:z-index={SHOWN - i}
      style:transform={`scale(${1 - i * 0.08})`} />
  {:else}
    <span
      class="bg-surface-2 text-dim grid h-full w-9 place-items-center rounded-md">
      <Icon name="list" class="h-4.5 w-4.5" />
    </span>
  {/each}
</span>
