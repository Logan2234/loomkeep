<script lang="ts">
  // The light a poster throws around itself under the pointer: the artwork
  // again, blurred, so it always has its colours. Goes right before the poster
  // inside a `group` that sets `isolate`; nothing is drawn until the hover.
  let { src }: { src: string | null } = $props();
</script>

{#if src}
  <img
    {src}
    alt=""
    aria-hidden="true"
    draggable="false"
    loading="lazy"
    class="pointer-events-none absolute inset-0 -z-1 hidden h-full w-full scale-104 object-cover opacity-0 blur-(--cover-glow,1.5rem) transition-[opacity,display] transition-discrete duration-300 motion-reduce:transition-none [@media(hover:hover)]:group-hover:block [@media(hover:hover)]:group-hover:opacity-55 [@media(hover:hover)]:starting:group-hover:opacity-0" />
{/if}
