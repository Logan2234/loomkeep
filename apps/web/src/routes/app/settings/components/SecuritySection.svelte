<script lang="ts">
  import ModalFormActions from "#lib/ui/ModalFormActions.svelte";
  import { VERIFICATION_RESEND_SECONDS } from "#lib/auth/resend-delay.js";
  import AppLockSetting from "./AppLockSetting.svelte";
  import SettingsLinkRow from "./SettingsLinkRow.svelte";
  import { page } from "$app/state";
  import {
    changeEmail,
    changePassword,
    checkUsernameAvailable,
    confirmEmailChange,
    getSessions,
    resendVerificationEmail,
    updateUsername,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { Cooldown } from "#lib/ui/cooldown.svelte.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import Icon from "#lib/ui/Icon.svelte";
  import OtpInput from "#lib/auth/OtpInput.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import PasswordInput from "#lib/auth/PasswordInput.svelte";
  import PasswordRequirements from "#lib/auth/PasswordRequirements.svelte";
  import { normalizeCodeInput } from "#lib/auth/one-time-code.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { USER_LIMITS, OTP_CODE_LENGTH } from "@loomkeep/shared/contracts";
  import {
    profilePath,
    isPasswordValid,
    PASSWORD_MIN_LENGTH,
    PASSWORD_MAX_LENGTH,
  } from "@loomkeep/shared/rules";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import { sectionHref } from "../nav";

  type SecurityModal = "username" | "email" | "password" | null;

  let openModal = $state<SecurityModal>(null);
  const verificationCooldown = new Cooldown();

  function closeModal() {
    checkUsernameAvailability.cancel();
    openModal = null;
  }

  let usernameInput = $state("");
  type UsernameCheck = "idle" | "checking" | "available" | "taken" | "error";
  let usernameCheck = $state<UsernameCheck>("idle");

  function openUsernameModal() {
    usernameInput = auth.user?.username ?? "";
    saveUsernameMut.reset();
    usernameCheck = "idle";
    openModal = "username";
  }

  // Debounced availability check, keyed on the current input value so a slow
  // response can never clobber the status of a value the user has since edited.
  const checkUsernameAvailability = debounce(async (value: string) => {
    try {
      const { available } = await checkUsernameAvailable(value);
      if (usernameInput.trim() === value) {
        usernameCheck = available ? "available" : "taken";
      }
    } catch {
      if (usernameInput.trim() === value) usernameCheck = "error";
    }
  }, SEARCH_DEBOUNCE_MS);

  function onUsernameInput() {
    const value = usernameInput.trim();
    if (!value || value === auth.user?.username) {
      usernameCheck = "idle";
      checkUsernameAvailability.cancel();
      return;
    }
    usernameCheck = "checking";
    checkUsernameAvailability.call(value);
  }

  const saveUsernameMut = createApiMutation(() => ({
    mutate: () => updateUsername({ username: usernameInput.trim() }),
    onSuccess: () => {
      openModal = null;
      toast.success(m.settings_username_updated());
    },
  }));

  function saveUsername() {
    if (usernameCheck !== "available") return;
    saveUsernameMut.mutate();
  }

  let emailInput = $state("");
  let emailAlreadyCurrentError = $state("");
  let emailStep: "form" | "code" = $state("form");
  let emailCodeInput = $state("");
  let emailCodesSent = $state(0);
  const emailCodeCooldown = new Cooldown();

  function openEmailModal() {
    emailInput = "";
    emailAlreadyCurrentError = "";
    saveEmailMut.reset();
    emailStep = "form";
    emailCodeInput = "";
    confirmEmailMut.reset();
    openModal = "email";
  }

  const saveEmailMut = createApiMutation(() => ({
    mutate: () => changeEmail({ newEmail: emailInput.trim() }),
    onSuccess: () => {
      emailStep = "code";
      emailCodesSent += 1;
      emailCodeCooldown.start(VERIFICATION_RESEND_SECONDS);
    },
  }));

  function saveEmail() {
    emailAlreadyCurrentError = "";
    if (emailInput.trim() === auth.user?.email) {
      emailAlreadyCurrentError = m.settings_email_already_current();
      return;
    }
    saveEmailMut.mutate();
  }

  const emailError = $derived(emailAlreadyCurrentError || saveEmailMut.error);

  const confirmEmailMut = createApiMutation(() => ({
    mutate: () => confirmEmailChange({ code: emailCodeInput.trim() }),
    onSuccess: () => {
      openModal = null;
      toast.success(m.settings_email_updated());
    },
  }));

  function confirmEmail() {
    confirmEmailMut.mutate();
  }

  const resendVerificationMut = createApiMutation(() => ({
    mutate: resendVerificationEmail,
    errorToast: true,
    onSuccess: () => verificationCooldown.start(VERIFICATION_RESEND_SECONDS),
  }));

  function resendVerification() {
    if (
      resendVerificationMut.loading ||
      verificationCooldown.remaining > 0 ||
      auth.user?.emailVerified
    ) {
      return;
    }
    resendVerificationMut.mutate();
  }

  const verificationSent = $derived(!!resendVerificationMut.data);

  let currentPasswordInput = $state("");
  let newPasswordInput = $state("");
  let confirmPasswordInput = $state("");
  let localPasswordError = $state("");

  function openPasswordModal() {
    currentPasswordInput = "";
    newPasswordInput = "";
    confirmPasswordInput = "";
    localPasswordError = "";
    savePasswordMut.reset();
    openModal = "password";
  }

  const savePasswordMut = createApiMutation(() => ({
    mutate: () =>
      changePassword({
        currentPassword: currentPasswordInput,
        newPassword: newPasswordInput,
      }),
    onSuccess: () => {
      openModal = null;
      toast.success(m.settings_password_updated());
    },
  }));

  function savePassword() {
    localPasswordError = "";
    if (!isPasswordValid(newPasswordInput)) {
      localPasswordError = m.settings_password_invalid();
      return;
    }
    // The V2 asks once: the eye shows what was typed.
    if (!isUiV2() && newPasswordInput !== confirmPasswordInput) {
      localPasswordError = m.settings_passwords_mismatch();
      return;
    }
    savePasswordMut.mutate();
  }

  const passwordError = $derived(localPasswordError || savePasswordMut.error);

  // The device count is read off the cache entry the devices page uses, so
  // "Aller plus loin" says what it leads to instead of just that it leads
  // somewhere.
  const sessionsQuery = createApiQuery(() => ({
    key: keys.sessions.all(),
    fetch: getSessions,
  }));

  const sessionsPreview = $derived.by(() => {
    const count = sessionsQuery.data?.length;
    if (count === undefined) return null;
    return count > 1
      ? m.settings_health_sessions_many({ count })
      : m.settings_health_sessions_one({ count });
  });
</script>

{#if auth.user}
  <section class="setting-block">
    {#if isUiV2()}
      <h2 class="setting-title mb-3">{m.auth_login_title()}</h2>
    {/if}
    <div class="setting-rows">
      <div
        id="username"
        use:flashAnchor={{ anchor: "username", hash: page.url.hash }}
        class="flex items-center justify-between gap-4 py-4 first:pt-0">
        <div>
          <p class="text-dim v2:text-soft text-sm">{m.common_username()}</p>
          <p class="font-semibold">{auth.user.username}</p>
        </div>
        <button
          class={isUiV2()
            ? "btn btn-ghost btn-sm shrink-0"
            : "link-accent text-sm"}
          onclick={openUsernameModal}>
          {m.common_edit()}
        </button>
      </div>
      <div
        id="email"
        use:flashAnchor={{ anchor: "email", hash: page.url.hash }}
        class="flex items-center justify-between gap-4 py-4">
        <div class="min-w-0">
          <p class="text-dim v2:text-soft text-sm">{m.common_email()}</p>
          <p class="flex items-center gap-1.5 font-semibold">
            <span class="truncate">{auth.user.email}</span>
            {#if auth.user.emailVerified}
              <span
                class="text-success shrink-0"
                aria-hidden="true"
                title={m.settings_email_verified()}>
                <Icon name="check" class="h-4 w-4" />
              </span>
              <span class="sr-only">{m.settings_email_verified()}</span>
            {:else}
              <span
                class="text-warning shrink-0"
                aria-hidden="true"
                title={m.settings_email_not_verified()}>
                <Icon name="warning" class="h-4 w-4" />
              </span>
              <span class="sr-only">{m.settings_email_not_verified()}</span>
            {/if}
          </p>

          {#if !auth.user.emailVerified}
            <div
              class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <button
                type="button"
                class="link-accent decoration-1"
                onclick={resendVerification}
                disabled={resendVerificationMut.loading ||
                  verificationCooldown.remaining > 0}>
                {#if resendVerificationMut.loading}
                  {m.common_sending()}
                {:else if verificationCooldown.remaining > 0}
                  {m.common_resend_cooldown({
                    seconds: verificationCooldown.remaining,
                  })}
                {:else}
                  {m.settings_resend_verification_email()}
                {/if}
              </button>
            </div>

            {#if verificationSent}
              <p class="text-success mt-1 text-xs">
                <Icon name="check" class="inline h-4 w-4" />
                {m.settings_verification_email_sent()}
              </p>
            {/if}
          {/if}
        </div>

        <button
          class={isUiV2()
            ? "btn btn-ghost btn-sm shrink-0"
            : "link-accent text-sm"}
          onclick={openEmailModal}>
          {m.common_edit()}
        </button>
      </div>
      <div
        id="password"
        use:flashAnchor={{ anchor: "password", hash: page.url.hash }}
        class="flex items-center justify-between gap-4 py-4 last:pb-0">
        <div>
          <p class="text-dim v2:text-soft text-sm">{m.common_password()}</p>
          <p class="font-semibold tracking-widest">••••••••</p>
        </div>
        <button
          class={isUiV2()
            ? "btn btn-ghost btn-sm shrink-0"
            : "link-accent text-sm"}
          onclick={openPasswordModal}>
          {m.common_edit()}
        </button>
      </div>
    </div>
  </section>

  <AppLockSetting />

  <p class="setting-heading">
    {m.settings_go_further()}
  </p>
  <ul class="setting-list">
    <li>
      <SettingsLinkRow
        icon="monitor"
        iconClass="text-accent v2:text-soft h-5 w-5 shrink-0"
        chevronClass="text-dim h-5 w-5 shrink-0"
        href={sectionHref("security/devices")}
        class="hover:bg-surface-2 flex items-center gap-3 px-4 py-3.5 transition-colors">
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">
            {m.settings_sessions_title()}
          </span>
          <span class="text-dim block truncate text-sm">
            {sessionsPreview ?? m.settings_open_sessions_description()}
          </span>
        </span>
      </SettingsLinkRow>
    </li>
    <li>
      <SettingsLinkRow
        icon="activity"
        iconClass="text-accent v2:text-soft h-5 w-5 shrink-0"
        chevronClass="text-dim h-5 w-5 shrink-0"
        href={sectionHref("security/activity")}
        class="hover:bg-surface-2 flex items-center gap-3 px-4 py-3.5 transition-colors">
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">
            {m.settings_activity_title()}
          </span>
          <span class="text-dim block truncate text-sm">
            {m.settings_activity_description()}
          </span>
        </span>
      </SettingsLinkRow>
    </li>
  </ul>

  {#if openModal === "username"}
    <Modal title={m.settings_change_username_title()} onclose={closeModal}>
      <form
        class="flex flex-col gap-3"
        onsubmit={(e) => {
          e.preventDefault();
          saveUsername();
        }}>
        {#if isUiV2()}
          {@const typed = usernameInput.trim()}
          <div
            class="input focus-within:border-accent flex items-center gap-2 rounded-2xl px-4 py-2.5">
            <span class="font-display flex min-w-0 flex-1 text-2xl font-bold">
              <span class="text-dim pr-0.5" aria-hidden="true">@</span>
              <input
                type="text"
                name="username"
                class="w-full min-w-0 bg-transparent focus-visible:outline-none!"
                minlength="1"
                maxlength={USER_LIMITS.username}
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                aria-label={m.common_username()}
                required
                bind:value={usernameInput}
                oninput={onUsernameInput} />
            </span>
            <span
              role="status"
              class="flex shrink-0 items-center gap-1.5 text-sm font-semibold {usernameCheck ===
              'available'
                ? 'text-success'
                : usernameCheck === 'taken' || usernameCheck === 'error'
                  ? 'text-danger'
                  : 'text-dim'}">
              {#if usernameCheck === "available"}
                <Icon name="check" class="h-4.5 w-4.5" />
                {m.settings_username_free()}
              {:else if usernameCheck === "taken"}
                <Icon name="x" class="h-4.5 w-4.5" />
                {m.settings_username_not_free()}
              {:else if usernameCheck === "checking"}
                {m.common_verifying()}
              {:else if typed && usernameCheck === "idle"}
                {m.settings_username_yours()}
              {/if}
            </span>
          </div>
          {#if usernameCheck === "error"}
            <p class="text-danger text-sm">
              {m.settings_username_check_error()}
            </p>
          {/if}
          <ul class="text-soft flex flex-col gap-2 text-sm">
            <li
              class="flex gap-2.5 transition-opacity duration-150 {usernameCheck ===
              'taken'
                ? 'opacity-50'
                : ''}">
              <Icon name="link" class="text-dim mt-px h-4.5 w-4.5 shrink-0" />
              <span class="min-w-0 wrap-anywhere">
                {m.settings_username_address()}
                <span class="text-fg font-semibold">
                  {location.host}{profilePath(typed)}
                </span>
              </span>
            </li>
            <li class="flex gap-2.5">
              <Icon
                name="warning"
                class="text-dim mt-px h-4.5 w-4.5 shrink-0" />
              {m.settings_username_old_links()}
            </li>
            <li class="flex gap-2.5">
              <Icon name="key" class="text-dim mt-px h-4.5 w-4.5 shrink-0" />
              {m.settings_username_sign_in()}
            </li>
          </ul>
        {:else}
          <label class="block">
            <span class="mb-1.5 block text-sm font-semibold">
              {m.common_username()}
            </span>
            <input
              type="text"
              name="username"
              class="input"
              minlength="1"
              maxlength={USER_LIMITS.username}
              autocomplete="username"
              required
              bind:value={usernameInput}
              oninput={onUsernameInput} />
          </label>
          {#if usernameCheck === "checking"}
            <p class="text-dim text-sm">{m.common_verifying()}</p>
          {:else if usernameCheck === "available"}
            <p class="text-success flex items-center gap-1.5 text-sm">
              <Icon name="check" class="h-4 w-4" />
              {m.settings_username_available()}
            </p>
          {:else if usernameCheck === "taken"}
            <p class="text-danger flex items-center gap-1.5 text-sm">
              <Icon name="warning" class="h-4 w-4" />
              {m.settings_username_taken()}
            </p>
          {:else if usernameCheck === "error"}
            <p class="text-danger flex items-center gap-1.5 text-sm">
              <Icon name="warning" class="h-4 w-4" />
              {m.settings_username_check_error()}
            </p>
          {/if}
        {/if}
        {#if saveUsernameMut.error}
          <p class="text-danger text-sm">{saveUsernameMut.error}</p>
        {/if}
        <ModalFormActions
          label={m.common_save()}
          busy={saveUsernameMut.loading}
          disabled={usernameCheck !== "available"}
          oncancel={closeModal} />
      </form>
    </Modal>
  {/if}

  {#if openModal === "email"}
    <Modal title={m.settings_change_email_title()} onclose={closeModal}>
      {#if emailStep === "form"}
        <form
          class="flex flex-col gap-3"
          onsubmit={(e) => {
            e.preventDefault();
            saveEmail();
          }}>
          <label class="block">
            <span class="mb-1.5 block text-sm font-semibold">
              {m.settings_new_email_label()}
            </span>
            <input
              type="email"
              name="email"
              class="input"
              autocomplete="email"
              required
              placeholder={auth.user?.email}
              bind:value={emailInput} />
            <p class="text-dim mt-1.5 text-xs">
              {m.settings_email_verification_desc()}
            </p>
          </label>
          {#if emailError}
            <p class="text-danger text-sm">{emailError}</p>
          {/if}
          <ModalFormActions
            label={m.common_save()}
            busy={saveEmailMut.loading}
            disabled={!emailInput.trim() ||
              emailInput.trim() === auth.user?.email}
            oncancel={closeModal} />
        </form>
      {:else if isUiV2()}
        <div class="flex flex-col gap-4">
          <p class="text-soft flex gap-3 text-sm">
            <Icon name="mail" class="text-dim mt-0.5 h-5 w-5 shrink-0" />
            <span>
              {m.settings_confirmation_sent()}
              <strong class="text-fg font-semibold">{emailInput}</strong>.
            </span>
          </p>
          <!-- A refused or a new code empties the boxes. -->
          {#key `${confirmEmailMut.error}-${emailCodesSent}`}
            <OtpInput
              length={OTP_CODE_LENGTH}
              label={m.common_code()}
              oninput={(code) => (emailCodeInput = code)}
              oncomplete={() => confirmEmailMut.loading || confirmEmail()} />
          {/key}
          {#if confirmEmailMut.error || saveEmailMut.error}
            <p class="text-danger text-sm" role="alert">
              {confirmEmailMut.error ?? saveEmailMut.error}
            </p>
          {/if}
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              class="link-accent text-sm font-semibold disabled:opacity-50"
              disabled={saveEmailMut.loading || emailCodeCooldown.remaining > 0}
              onclick={() => saveEmailMut.mutate()}>
              {emailCodeCooldown.remaining > 0
                ? m.common_resend_cooldown({
                    seconds: emailCodeCooldown.remaining,
                  })
                : m.auth_mfa_resend_email_code()}
            </button>
            <button
              type="button"
              class="btn btn-ghost"
              onclick={() => (emailStep = "form")}>
              {m.common_back()}
            </button>
          </div>
        </div>
      {:else}
        <form
          class="flex flex-col gap-3"
          onsubmit={(e) => {
            e.preventDefault();
            confirmEmail();
          }}>
          <p class="text-sm">
            {m.settings_confirmation_sent()} <strong>{emailInput}</strong>.
          </p>
          <label class="block">
            <span class="mb-1.5 block text-sm font-semibold">
              {m.common_code()}
            </span>
            <input
              type="text"
              name="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              minlength={OTP_CODE_LENGTH}
              required
              enterkeyhint="done"
              class="input"
              placeholder="123456"
              value={emailCodeInput}
              oninput={(e) =>
                (emailCodeInput = normalizeCodeInput(
                  e.currentTarget,
                  OTP_CODE_LENGTH,
                ))} />
          </label>
          {#if confirmEmailMut.error}
            <p class="text-danger text-sm">{confirmEmailMut.error}</p>
          {/if}
          <ModalFormActions
            label={m.common_confirm()}
            busyLabel={m.common_verifying()}
            busy={confirmEmailMut.loading}
            disabled={emailCodeInput.trim().length !== OTP_CODE_LENGTH}
            cancelLabel={m.common_back()}
            oncancel={() => (emailStep = "form")} />
        </form>
      {/if}
    </Modal>
  {/if}

  {#if openModal === "password"}
    <Modal title={m.settings_change_password_title()} onclose={closeModal}>
      <form
        class="flex flex-col gap-3"
        onsubmit={(e) => {
          e.preventDefault();
          savePassword();
        }}>
        <label class="block">
          <span class="mb-1.5 block text-sm font-semibold">
            {m.common_current_password()}
          </span>
          <PasswordInput
            name="currentPassword"
            autocomplete="current-password"
            enterkeyhint="next"
            minlength={1}
            required
            bind:value={currentPasswordInput} />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-semibold">
            {m.common_new_password()}
          </span>
          <PasswordInput
            name="newPassword"
            autocomplete="new-password"
            enterkeyhint="next"
            minlength={PASSWORD_MIN_LENGTH}
            maxlength={PASSWORD_MAX_LENGTH}
            required
            bind:value={newPasswordInput} />
          <div class="mt-2">
            <PasswordRequirements value={newPasswordInput} />
          </div>
        </label>
        {#if !isUiV2()}
          <label class="block">
            <span class="mb-1.5 block text-sm font-semibold">
              {m.settings_confirm_password_label()}
            </span>
            <PasswordInput
              name="confirmPassword"
              autocomplete="new-password"
              enterkeyhint="done"
              minlength={PASSWORD_MIN_LENGTH}
              maxlength={PASSWORD_MAX_LENGTH}
              required
              bind:value={confirmPasswordInput} />
          </label>
        {/if}
        {#if passwordError}
          <p class="text-danger text-sm">{passwordError}</p>
        {/if}
        <ModalFormActions
          label={m.common_save()}
          busy={savePasswordMut.loading}
          disabled={!currentPasswordInput ||
            !isPasswordValid(newPasswordInput) ||
            (!isUiV2() && !confirmPasswordInput)}
          oncancel={closeModal} />
      </form>
    </Modal>
  {/if}
{/if}
