<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import AuthTitle from "#lib/auth/AuthTitle.svelte";
  import AuthField from "#lib/auth/AuthField.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { resetPassword } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import PasswordInput from "#lib/auth/PasswordInput.svelte";
  import PasswordRequirements from "#lib/auth/PasswordRequirements.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import {
    isPasswordValid,
    PASSWORD_MIN_LENGTH,
    PASSWORD_MAX_LENGTH,
  } from "@loomkeep/shared/rules";

  const token = page.url.searchParams.get("token") ?? "";

  let newPassword = $state("");
  let confirmPassword = $state("");
  let localError = $state<string | null>(null);

  const resetMut = createApiMutation(() => ({
    mutate: () => resetPassword(token, newPassword),
    onSuccess: () => goto("/login"),
  }));

  const error = $derived(localError ?? resetMut.error);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    localError = null;

    if (newPassword !== confirmPassword) {
      localError = m.auth_reset_password_mismatch();
      return;
    }

    resetMut.mutate();
  }
</script>

<svelte:head>
  <title>{m.auth_forgot_password_title()} · {m.common_loomkeep()}</title>
</svelte:head>

<div class="flex flex-col gap-4">
  <AuthTitle>
    {m.common_new_password()}
  </AuthTitle>

  {#if !token}
    <p class="text-danger text-sm">
      {m.link_invalid_missing_token()}
    </p>
  {:else}
    <form onsubmit={submit} class="flex flex-col gap-4">
      <AuthField label={m.common_new_password()}>
        {#snippet children(field)}
          <PasswordInput
            id={field.id}
            placeholder={m.common_new_password()}
            name="newPassword"
            ariaLabel={m.common_new_password()}
            autocomplete="new-password"
            enterkeyhint="next"
            bind:value={newPassword}
            minlength={PASSWORD_MIN_LENGTH}
            maxlength={PASSWORD_MAX_LENGTH}
            required />
        {/snippet}
      </AuthField>
      <PasswordRequirements value={newPassword} />
      <AuthField label={m.auth_reset_password_confirm_placeholder()}>
        {#snippet children(field)}
          <PasswordInput
            id={field.id}
            placeholder={m.auth_reset_password_confirm_placeholder()}
            name="confirmPassword"
            ariaLabel={m.auth_reset_password_confirm_placeholder()}
            autocomplete="new-password"
            enterkeyhint="done"
            bind:value={confirmPassword}
            minlength={PASSWORD_MIN_LENGTH}
            maxlength={PASSWORD_MAX_LENGTH}
            required />
        {/snippet}
      </AuthField>
      {#if error}<p class="text-danger text-sm">{error}</p>{/if}
      <button
        type="submit"
        class="btn btn-primary"
        disabled={resetMut.loading || !isPasswordValid(newPassword)}>
        <BusyLabel busy={resetMut.loading} busyLabel={m.common_save_loading()}>
          {m.common_reset()}
        </BusyLabel>
      </button>
    </form>
  {/if}

  <p class="text-center">
    <a href="/login" class="link-accent text-sm">{m.auth_back_to_login()}</a>
  </p>
</div>
