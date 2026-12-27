<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { page } from "$app/state";
  import { resendVerificationEmail, verifyEmail } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isDeadLink } from "#lib/auth/link-outcome.js";
  import LinkOutcome from "#lib/auth/LinkOutcome.svelte";
  import { VERIFICATION_RESEND_SECONDS } from "#lib/auth/resend-delay.js";
  import { Cooldown } from "#lib/ui/cooldown.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { onMount } from "svelte";

  const token = page.url.searchParams.get("token") ?? "";
  let verified = $state(false);
  // Refused for good, as opposed to a failure worth trying again.
  let dead = $state(!token);

  // A mutation, sent once: the token is single-use, and a query's refetch
  // (tab focus, remount) spent it again and replaced the success with
  // "invalid link".
  const verifyMut = createApiMutation(() => ({
    mutate: verifyEmail,
    onSuccess: () => {
      verified = true;
      if (auth.user) auth.user = { ...auth.user, emailVerified: true };
    },
    onError: (err) => (dead = isDeadLink(err)),
  }));
  onMount(() => {
    if (token) verifyMut.mutate(token);
  });

  const status = $derived<"pending" | "done" | "error">(
    verified ? "done" : !token || verifyMut.error ? "error" : "pending",
  );
  const error = $derived(
    !token ? m.link_invalid_missing_token() : verifyMut.error,
  );

  const cooldown = new Cooldown();
  $effect(() => () => cooldown.stop());
  const resendMut = createApiMutation(() => ({
    mutate: resendVerificationEmail,
    onSuccess: () => cooldown.start(VERIFICATION_RESEND_SECONDS),
  }));
  // Often a link opened a second time: what it was for is done.
  const confirmed = $derived(verified || (dead && !!auth.user?.emailVerified));
</script>

<svelte:head>
  <title>{m.auth_verify_email_title()} · {m.common_loomkeep()}</title>
</svelte:head>

{#snippet open()}
  <a href={auth.isLoggedIn ? "/app" : "/login"} class="btn btn-primary">
    {auth.isLoggedIn ? m.cancel_deletion_open() : m.common_login()}
  </a>
{/snippet}

{#if confirmed}
  <LinkOutcome
    page="/verify-email"
    seal="check"
    tone="good"
    title={m.auth_verify_email_confirmed_title()}
    body={m.auth_verify_email_confirmed_body()}
    actions={open} />
{:else if status === "pending"}
  <LinkOutcome
    page="/verify-email"
    title={m.auth_verify_email_title()}
    body={m.auth_verify_email_pending()} />
{:else if dead}
  <LinkOutcome
    page="/verify-email"
    seal="x"
    tone="bad"
    title={m.link_dead_title()}
    body={auth.user
      ? m.auth_verify_email_dead_resend({ email: auth.user.email })
      : m.auth_verify_email_dead_login()}>
    {#snippet actions()}
      {#if auth.user}
        <button
          type="button"
          class="btn btn-primary"
          disabled={resendMut.loading || cooldown.remaining > 0}
          onclick={() => resendMut.mutate()}>
          <BusyLabel
            busy={resendMut.loading}
            done={!resendMut.error}
            busyLabel={m.common_sending()}>
            {cooldown.remaining > 0
              ? m.common_resend_cooldown({ seconds: cooldown.remaining })
              : m.auth_verify_email_resend()}
          </BusyLabel>
        </button>
        {#if resendMut.error}
          <p class="text-danger text-sm">{resendMut.error}</p>
        {:else if cooldown.remaining > 0}
          <p class="text-success text-sm font-semibold" role="status">
            {m.auth_register_check_email_sent()}
          </p>
        {/if}
        <a href="/app" class="btn btn-ghost">{m.cancel_deletion_open()}</a>
      {:else}
        {@render open()}
      {/if}
    {/snippet}
  </LinkOutcome>
{:else}
  <LinkOutcome
    page="/verify-email"
    seal="x"
    tone="bad"
    title={m.link_failed_title()}
    body={error ?? ""}>
    {#snippet actions()}
      <button
        type="button"
        class="btn btn-primary"
        onclick={() => verifyMut.mutate(token)}>
        {m.common_retry()}
      </button>
    {/snippet}
  </LinkOutcome>
{/if}
