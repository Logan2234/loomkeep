<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { useQueryClient, type Query } from "@tanstack/svelte-query";
  import Banner from "./Banner.svelte";
  import Icon from "./Icon.svelte";

  // A page whose subject could not be loaded: nothing else to show than why,
  // another try and the way back.
  let {
    message,
    icon,
    backHref,
    backLabel,
    title = m.common_page_error_title(),
    stale = false,
  }: {
    message: string;
    icon: IconName;
    backHref: string;
    /** The V1's link; the V2 says "Back". */
    backLabel: string;
    title?: string;
    /** The page still shows an earlier copy of its subject: a line is enough. */
    stale?: boolean;
  } = $props();

  const client = useQueryClient();
  let retrying = $state(false);

  const FAILED = {
    type: "active",
    predicate: (query: Query) => query.state.status === "error",
  } as const;
  // Nothing to try again when the page itself says no: an age limit, a list
  // one can't see.
  const retryable = client.getQueryCache().findAll(FAILED).length > 0;

  async function retry() {
    retrying = true;
    await client.refetchQueries(FAILED);
    retrying = false;
  }
</script>

{#if stale}
  <div class="mx-auto max-w-4xl px-5 py-6 md:px-8">
    <Banner variant="error">{message}</Banner>
  </div>
{:else if isUiV2()}
  <div
    class="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center"
    role="alert">
    <Icon name={icon} class="text-dim h-12 w-12" />
    <h1 class="font-display mt-3 text-2xl font-extrabold text-balance">
      {title}
    </h1>
    <p class="text-soft mt-1.5 max-w-md">{message}</p>
    <div class="mt-5 flex flex-wrap justify-center gap-2.5">
      {#if retryable}
        <button
          type="button"
          class="btn btn-primary"
          disabled={retrying}
          onclick={retry}>
          <BusyLabel busy={retrying} busyLabel={m.common_loading()}>
            {m.common_retry()}
          </BusyLabel>
        </button>
      {/if}
      <a href={backHref} onclick={goBack} class="btn btn-ghost">
        {m.common_back()}
      </a>
    </div>
  </div>
{:else}
  <div class="mx-auto max-w-4xl px-5 py-6 md:px-8">
    <Banner variant="error">{message}</Banner>
    <a href={backHref} onclick={goBack} class="btn btn-ghost mt-4">
      ← {backLabel}
    </a>
  </div>
{/if}
