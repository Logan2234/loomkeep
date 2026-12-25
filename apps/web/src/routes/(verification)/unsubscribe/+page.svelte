<script lang="ts">
  import { page } from "$app/state";
  import { unsubscribeNewsletter } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isDeadLink } from "#lib/auth/link-outcome.js";
  import LinkOutcome from "#lib/auth/LinkOutcome.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { onMount } from "svelte";
  import Wordmark from "#lib/ui/Wordmark.svelte";

  const token = page.url.searchParams.get("token") ?? "";

  let unsubscribed = $state(false);
  // Refused for good, as opposed to a failure worth trying again.
  let dead = $state(!token);

  // A mutation, sent once: the token is reusable, and a query's refetch (tab
  // focus) unsubscribed again someone who had subscribed back meanwhile.
  const unsubscribeMut = createApiMutation(() => ({
    mutate: unsubscribeNewsletter,
    onSuccess: () => (unsubscribed = true),
    onError: (err) => (dead = isDeadLink(err)),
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

{#if isUiV2()}
  {#snippet choose(cls: string)}
    <!-- Signed out, the login page leads back there. -->
    <a href="/app/settings/communications#newsletter" class="btn {cls}">
      {m.newsletter_choose()}
    </a>
  {/snippet}

  {#if status === "done"}
    <LinkOutcome
      page="/unsubscribe"
      seal="bell-off"
      title={m.newsletter_unsubscribed_title()}
      body={`${m.newsletter_unsubscribe_done()} ${m.newsletter_unsubscribed_body()}`}>
      {#snippet actions()}
        <a href={auth.isLoggedIn ? "/app" : "/"} class="btn btn-primary">
          {m.cancel_deletion_open()}
        </a>
        {@render choose("btn-ghost")}
      {/snippet}
    </LinkOutcome>
  {:else if status === "pending"}
    <LinkOutcome
      page="/unsubscribe"
      title={m.newsletter_unsubscribe_title()}
      body={m.newsletter_unsubscribe_pending()} />
  {:else if dead}
    <LinkOutcome
      page="/unsubscribe"
      seal="x"
      tone="bad"
      title={m.link_dead_title()}
      body={m.newsletter_unsubscribe_dead()}>
      {#snippet actions()}{@render choose("btn-primary")}{/snippet}
    </LinkOutcome>
  {:else}
    <LinkOutcome
      page="/unsubscribe"
      seal="x"
      tone="bad"
      title={m.link_failed_title()}
      body={error ?? ""}>
      {#snippet actions()}
        <button
          type="button"
          class="btn btn-primary"
          onclick={() => unsubscribeMut.mutate(token)}>
          {m.common_retry()}
        </button>
      {/snippet}
    </LinkOutcome>
  {/if}
{:else}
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
{/if}
