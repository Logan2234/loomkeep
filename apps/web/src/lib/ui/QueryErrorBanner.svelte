<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient, type QueryKey } from "@tanstack/svelte-query";
  import Banner from "./Banner.svelte";

  let {
    message,
    queryKey,
    onRetry,
    class: cls = "mb-4",
  }: {
    message: string;
    class?: string;
  } & (
    | { queryKey: QueryKey; onRetry?: undefined }
    | { queryKey?: undefined; onRetry: () => unknown }
  ) = $props();

  const client = useQueryClient();
  let retrying = $state(false);

  async function retry() {
    retrying = true;
    try {
      await (onRetry ? onRetry() : client.refetchQueries({ queryKey }));
    } finally {
      retrying = false;
    }
  }
</script>

<Banner variant="error" class={cls}>
  <div class="flex items-center justify-between gap-3">
    <span>{message}</span>
    <button
      type="button"
      class="btn btn-ghost btn-sm shrink-0"
      onclick={retry}
      disabled={retrying}>
      <BusyLabel busy={retrying} busyLabel={m.common_loading()}>
        {m.common_retry()}
      </BusyLabel>
    </button>
  </div>
</Banner>
