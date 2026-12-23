<script lang="ts">
  // Infinite scroll: loads the list's next page when it nears the viewport.
  import { inView } from "#lib/actions/inView.js";

  let {
    query,
    class: className = "h-10",
  }: {
    query: { hasNextPage: boolean; fetchNextPage: () => void };
    class?: string;
  } = $props();
</script>

{#if query.hasNextPage}
  <div
    aria-hidden="true"
    class={className}
    use:inView={{
      onEnter: () => query.fetchNextPage(),
      rootMargin: "400px",
    }}>
  </div>
{/if}
