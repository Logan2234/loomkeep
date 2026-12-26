<script lang="ts">
  import { page } from "$app/state";
  import { cancelAccountDeletionWithToken } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isDeadLink } from "#lib/auth/link-outcome.js";
  import LinkOutcome from "#lib/auth/LinkOutcome.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { onMount } from "svelte";

  const token = page.url.searchParams.get("token") ?? "";
  let cancelled = $state(false);
  // Refused for good, as opposed to a failure worth trying again.
  let dead = $state(!token);

  // A mutation, sent once: the link works a single time, and a query's
  // refetch (tab focus, remount) spent it again and replaced the success with
  // "invalid link".
  const cancelMut = createApiMutation(() => ({
    mutate: cancelAccountDeletionWithToken,
    onSuccess: () => {
      cancelled = true;
      if (auth.user) auth.user = { ...auth.user, deletionScheduledFor: null };
    },
    onError: (err) => (dead = isDeadLink(err)),
  }));
  onMount(() => {
    if (token) cancelMut.mutate(token);
  });

  const status = $derived<"pending" | "done" | "error">(
    cancelled ? "done" : !token || cancelMut.error ? "error" : "pending",
  );
  const error = $derived(
    !token ? m.link_invalid_missing_token() : cancelMut.error,
  );
</script>

<svelte:head>
  <title>{m.cancel_deletion_title()} · {m.common_loomkeep()}</title>
</svelte:head>

{#snippet open()}
  <a href={auth.isLoggedIn ? "/app" : "/login"} class="btn btn-primary">
    {auth.isLoggedIn ? m.cancel_deletion_open() : m.common_login()}
  </a>
{/snippet}

{#if status === "done"}
  <LinkOutcome
    page="/account/cancel-deletion"
    seal="heart"
    title={m.cancel_deletion_kept_title()}
    body={m.cancel_deletion_kept_body()}>
    {#snippet actions()}
      {@render open()}
      <a
        href={auth.isLoggedIn
          ? "/app/settings/security#password"
          : "/forgot-password"}
        class="btn btn-ghost">
        {m.settings_change_password_title()}
      </a>
    {/snippet}
  </LinkOutcome>
{:else if status === "pending"}
  <LinkOutcome
    page="/account/cancel-deletion"
    title={m.cancel_deletion_title()}
    body={m.cancel_deletion_pending()} />
{:else if dead}
  <LinkOutcome
    page="/account/cancel-deletion"
    seal="x"
    tone="bad"
    title={m.link_dead_title()}
    body={m.cancel_deletion_dead()}
    actions={open} />
{:else}
  <LinkOutcome
    page="/account/cancel-deletion"
    seal="x"
    tone="bad"
    title={m.link_failed_title()}
    body={error ?? ""}>
    {#snippet actions()}
      <button
        type="button"
        class="btn btn-primary"
        onclick={() => cancelMut.mutate(token)}>
        {m.common_retry()}
      </button>
    {/snippet}
  </LinkOutcome>
{/if}
