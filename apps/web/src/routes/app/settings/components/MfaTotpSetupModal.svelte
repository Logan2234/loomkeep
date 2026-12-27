<script lang="ts">
  import ModalFormActions from "#lib/ui/ModalFormActions.svelte";
  import QrCode from "#lib/ui/QrCode.svelte";
  import OtpInput from "#lib/auth/OtpInput.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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
</script>

<Modal title={m.settings_mfa_totp_setup_title()} {onclose}>
  {#if step === "scan"}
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
      {#if isUiV2()}
        {#key invalid}
          <OtpInput
            length={OTP_CODE_LENGTH}
            label={m.common_code()}
            oninput={(typed) => (code = typed)}
            oncomplete={() => busy || onconfirm()} />
        {/key}
      {:else}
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
      {/if}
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
