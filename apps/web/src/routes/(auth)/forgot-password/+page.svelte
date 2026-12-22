<script lang="ts">
  import AuthField from "#lib/auth/AuthField.svelte";
  import { forgotPassword } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import FieldError from "#lib/ui/FieldError.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let email = $state("");
  let submitted = $state(false);

  const submitMut = createApiMutation(() => ({
    mutate: forgotPassword,
    coveredFields: ["email"],
    onSuccess: () => (submitted = true),
  }));

  function submit(event: SubmitEvent) {
    event.preventDefault();
    submitMut.mutate(email);
  }
</script>

<svelte:head>
  <title>{m.auth_forgot_password_title()} · {m.common_loomkeep()}</title>
</svelte:head>

<div class="flex flex-col gap-4">
  <h1
    class="font-display v2:mb-2 v2:text-3xl v2:font-extrabold v2:tracking-tight text-2xl font-bold">
    {m.auth_forgot_password_title()}
  </h1>

  {#if !submitted}
    <p class="text-dim text-sm">
      {m.auth_forgot_password_body()}
    </p>
    <form onsubmit={submit} class="flex flex-col gap-4">
      <AuthField label={m.common_email()}>
        {#snippet children(id)}
          <input
            {id}
            type="email"
            name="email"
            autocomplete="email"
            enterkeyhint="send"
            aria-label={m.common_email()}
            aria-invalid={submitMut.fieldErrors.email ? "true" : undefined}
            aria-describedby={submitMut.fieldErrors.email
              ? "forgot-password-email-error"
              : undefined}
            placeholder={m.common_email()}
            bind:value={email}
            required
            class="input" />
        {/snippet}
      </AuthField>
      <FieldError
        id="forgot-password-email-error"
        message={submitMut.fieldErrors.email} />
      {#if submitMut.error}
        <p class="text-danger text-sm">{submitMut.error}</p>
      {/if}
      <button
        type="submit"
        class="btn btn-primary"
        disabled={submitMut.loading}>
        {submitMut.loading
          ? m.common_sending()
          : m.auth_forgot_password_action()}
      </button>
    </form>
  {:else}
    <p class="text-dim text-sm">
      {m.auth_forgot_password_sent()}
    </p>
  {/if}

  <p class="text-center">
    <a href="/login" class="link-accent text-sm">{m.auth_back_to_login()}</a>
  </p>
</div>
