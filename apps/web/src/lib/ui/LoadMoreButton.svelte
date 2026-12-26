<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  let {
    query,
    class: className = "btn btn-ghost",
  }: {
    query: {
      isFetchingNextPage: boolean;
      fetchNextPage: () => void;
    };
    class?: string;
  } = $props();
</script>

<button
  type="button"
  class={className}
  disabled={query.isFetchingNextPage}
  onclick={() => query.fetchNextPage()}>
  <BusyLabel busy={query.isFetchingNextPage} busyLabel={m.common_loading()}>
    {m.common_load_more()}
  </BusyLabel>
</button>
