<script lang="ts">
  import ModalFormActions from "#lib/ui/ModalFormActions.svelte";
  import QrCode from "#lib/ui/QrCode.svelte";
  import OtpInput from "#lib/auth/OtpInput.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { normalizeCodeInput } from "#lib/auth/one-time-code.js";
  import { OTP_CODE_LENGTH } from "@loomkeep/shared/contracts";
  let {
    step = $bindable<"scan" | "confirm">("scan"),
    code = $bindable(""),
    otpauthUri,
    secret,
    busy,
    invalid,
    onconfirm,
    onclose,
  }: {
    step?: "scan" | "confirm";
    code?: string;
    otpauthUri: string;
    secret: string;
    busy: boolean;
    invalid: boolean;
    onconfirm: () => void;
    onclose: () => void;
  } = $props();

  const copyFeedback = new CopyFeedback();
  $effect(() => () => copyFeedback.reset());
  // By fours, for whoever types it on another device.
  const spacedSecret = $derived(secret.match(/.{1,4}/g)?.join(" ") ?? "");
</script>

{#snippet stepNumber(number: number)}
  <span
    class="bg-surface-2 font-display grid size-7 shrink-0 place-items-center rounded-full text-sm font-extrabold">
    {number}
  </span>
{/snippet}

<Modal title={m.settings_mfa_totp_setup_title()} {onclose}>
  {#if isUiV2()}
    <ol class="flex flex-col gap-6">
      <li class="flex gap-3">
        {@render stepNumber(1)}
        <div class="min-w-0 flex-1">
          <p class="leading-7 font-semibold">{m.settings_mfa_totp_scan()}</p>
          <div class="mt-2 flex items-center gap-4">
            <QrCode text={otpauthUri} class="h-34 w-34 shrink-0 p-2!" />
            <p class="text-soft text-sm">{m.settings_mfa_totp_scan_apps()}</p>
          </div>
          {#if secret}
            <p class="text-soft mt-4 text-sm">
              {m.settings_mfa_totp_type_key()}
            </p>
            <div
              class="bg-surface-2 mt-1.5 flex items-center gap-2 rounded-xl py-1.5 pr-1.5 pl-3.5">
              <span
                class="min-w-0 flex-1 font-mono text-sm tracking-wide wrap-break-word">
                {spacedSecret}
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-sm shrink-0"
                onclick={() => copyFeedback.copy(secret, true)}>
                <CopyLabel
                  copied={!!copyFeedback.value}
                  label={m.common_copy()}
                  copiedLabel={m.common_copied()}
                  icon="copy" />
              </button>
            </div>
          {/if}
        </div>
      </li>
      <li class="flex gap-3">
        {@render stepNumber(2)}
        <div class="min-w-0 flex-1">
          <p class="mb-2 leading-7 font-semibold">
            {m.settings_mfa_totp_type_code()}
          </p>
          <!-- A refused code empties the boxes. -->
          {#key invalid}
            <OtpInput
              length={OTP_CODE_LENGTH}
              label={m.common_code()}
              autofocus={invalid || !layout.compact}
              oninput={(typed) => (code = typed)}
              oncomplete={() => busy || onconfirm()} />
          {/key}
          {#if invalid}
            <p class="text-danger mt-2 text-sm" role="alert">
              {m.settings_mfa_totp_invalid_code()}
            </p>
          {/if}
        </div>
      </li>
    </ol>
  {:else if step === "scan"}
    <div class="flex flex-col items-center gap-4">
      <QrCode text={otpauthUri} />
      <p class="text-dim max-w-xs text-center text-sm">
        {m.settings_mfa_totp_scan_hint()}
      </p>
      {#if secret}
        <p class="w-full text-center">
          <span class="text-dim text-xs">
            {m.settings_mfa_totp_manual_entry_label()}
          </span>
          <span class="block font-mono text-sm tracking-widest select-all">
            {secret}
          </span>
        </p>
      {/if}
      <button
        type="button"
        class="btn btn-primary w-full"
        disabled={!otpauthUri}
        onclick={() => (step = "confirm")}>
        {m.common_next()}
      </button>
    </div>
  {:else}
    <form
      class="flex flex-col gap-3"
      onsubmit={(e) => {
        e.preventDefault();
        onconfirm();
      }}>
      <p class="text-sm">{m.settings_mfa_totp_confirm_hint()}</p>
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
          class="input font-mono text-lg tracking-[0.3em]"
          placeholder="000000"
          value={code}
          oninput={(e) =>
            (code = normalizeCodeInput(e.currentTarget, OTP_CODE_LENGTH))} />
      </label>
      {#if invalid}
        <p class="text-danger text-sm">
          {m.settings_mfa_totp_invalid_code()}
        </p>
      {/if}
      <ModalFormActions
        label={m.common_enable()}
        {busy}
        disabled={code.trim().length !== OTP_CODE_LENGTH}
        cancelLabel={m.common_back()}
        oncancel={() => (step = "scan")} />
    </form>
  {/if}
</Modal>
