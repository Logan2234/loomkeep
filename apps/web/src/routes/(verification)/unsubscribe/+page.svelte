<script lang="ts">
  import { page } from "$app/state";
  import { unsubscribeNewsletter } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isDeadLink } from "#lib/auth/link-outcome.js";
  import LinkOutcome from "#lib/auth/LinkOutcome.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { onMount } from "svelte";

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
