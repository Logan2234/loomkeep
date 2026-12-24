<script lang="ts">
  import { page } from "$app/state";
  import { unsubscribeNewsletter } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { onMount } from "svelte";
  import Wordmark from "#lib/ui/Wordmark.svelte";

  const token = page.url.searchParams.get("token") ?? "";

  let unsubscribed = $state(false);

  // A mutation, sent once: the token is reusable, and a query's refetch (tab
  // focus) unsubscribed again someone who had subscribed back meanwhile.
  const unsubscribeMut = createApiMutation(() => ({
    mutate: unsubscribeNewsletter,
    onSuccess: () => (unsubscribed = true),
  }));
  onMount(() => {
    if (token) unsubscribeMut.mutate(token);
  });

  const status = $derived<"pending" | "done" | "error">(
    unsubscribed
      ? "done"
      : !token || unsubscribeMut.error
        ? "error"
        : "pending",
  );
  const error = $derived(
    !token ? m.link_invalid_missing_token() : unsubscribeMut.error,
  );
</script>

<svelte:head>
  <title>{m.newsletter_unsubscribe_title()} · {m.common_loomkeep()}</title>
</svelte:head>

<div class="flex min-h-svh items-center justify-center px-4 py-12">
  <div class="w-full max-w-sm">
    <div class="mb-8 text-center">
      <p class="font-display text-3xl font-extrabold tracking-tight">
        <Wordmark />
      </p>
    </div>

    <div class="card flex flex-col gap-4 p-7">
      <h1 class="font-display text-xl font-bold">
        {m.newsletter_unsubscribe_title()}
      </h1>

      {#if status === "pending"}
        <p class="text-dim text-sm">{m.newsletter_unsubscribe_pending()}</p>
      {:else if status === "done"}
        <p class="text-dim text-sm">{m.newsletter_unsubscribe_done()}</p>
      {:else}
        <p class="text-danger text-sm">{error}</p>
      {/if}

      <p class="text-dim text-center text-sm">
        <a href="/" class="link-accent">{m.common_loomkeep()}</a>
      </p>
    </div>
  </div>
</div>
