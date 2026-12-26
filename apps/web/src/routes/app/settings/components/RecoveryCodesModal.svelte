<script lang="ts">
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
  import { downloadBlob, datedFilename } from "#lib/ui/download.js";
  import { formatDate } from "#lib/ui/format.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { RECOVERY_CODE_LENGTH } from "@loomkeep/shared/contracts";
  let {
    codes,
    accountEmail,
    onclose,
  }: { codes: string[]; accountEmail: string; onclose: () => void } = $props();
  const v2 = isUiV2();
  const copyFeedback = new CopyFeedback();
  // Copied or downloaded at least once: closing then loses nothing.
  let kept = $state(false);
  let leaving = $state(false);
  const recoveryCopied = $derived(copyFeedback.value === true);
  $effect(() => {
    void codes;
    copyFeedback.reset();
    kept = false;
    return () => copyFeedback.reset();
  });
  async function copyAllCodes() {
    kept = (await copyFeedback.copy(codes.join("\n"), true)) || kept;
  }

  const groupCode = (code: string): string =>
    `${code.slice(0, RECOVERY_CODE_LENGTH / 2)}-${code.slice(RECOVERY_CODE_LENGTH / 2)}`;

  /**
   * Plain text rather than PDF: it needs no dependency, prints fine, and is
   * readable from a password manager's secure note — which is where these
   * belong. Shown once and never again, so a copy-to-clipboard alone loses
   * them to the next thing the user copies.
   */
  function downloadCodes() {
    const header = [
      m.settings_mfa_recovery_file_header({ account: accountEmail }),
      m.settings_mfa_recovery_file_generated({
        date: formatDate(new Date().toISOString()),
      }),
      "",
    ];
    downloadBlob(
      [...header, ...codes.map(groupCode), ""].join("\r\n"),
      "text/plain;charset=utf-8",
      datedFilename(`loomkeep-recovery-codes`, "txt"),
    );
    kept = true;
  }
</script>

{#if v2 && leaving}
  <Modal
    title={m.settings_mfa_recovery_unsaved_title()}
    onclose={() => (leaving = false)}>
    <p class="text-soft leading-relaxed">
      {m.settings_mfa_recovery_unsaved_body()}
    </p>
    <div class="mt-5 flex flex-wrap justify-end gap-2">
      <button type="button" class="btn btn-ghost" onclick={onclose}>
        {m.settings_mfa_recovery_unsaved_close()}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        onclick={() => (leaving = false)}>
        {m.settings_mfa_recovery_unsaved_back()}
      </button>
    </div>
  </Modal>
{:else if v2}
  <Modal
    title={m.settings_mfa_recovery_reveal_title()}
    onclose={() => (kept ? onclose() : (leaving = true))}>
    <p class="text-soft mb-4 leading-relaxed">
      {m.settings_mfa_recovery_reveal_lead()}
    </p>
    <!-- One click selects every code, ready to copy; the numbers stay out. -->
    <ol
      class="bg-surface-2 grid grid-cols-2 gap-x-5 gap-y-3 rounded-2xl px-5 py-4 select-all max-sm:px-4">
      {#each codes as code, i (code)}
        <li class="flex items-baseline gap-2.5">
          <span class="text-dim w-3 text-xs select-none" aria-hidden="true">
            {i + 1}
          </span>
          <span
            class="font-semibold tracking-wide tabular-nums sm:text-[1.0625rem]">
            {groupCode(code)}
          </span>
        </li>
      {/each}
    </ol>
    <div class="mt-3.5 grid grid-cols-2 gap-2.5">
      <button type="button" class="btn btn-ghost" onclick={copyAllCodes}>
        <Icon name={recoveryCopied ? "check" : "copy"} class="h-4 w-4" />
        <CopyLabel
          copied={!!recoveryCopied}
          label={m.common_copy()}
          copiedLabel={m.common_copied()} />
      </button>
      <button type="button" class="btn btn-ghost" onclick={downloadCodes}>
        <Icon name="download" class="h-4 w-4" />
        {m.common_download()}
      </button>
    </div>
    <button
      type="button"
      class="btn btn-primary mt-2.5 w-full"
      onclick={onclose}>
      {m.settings_mfa_recovery_acknowledge()}
    </button>
  </Modal>
{:else}
  <Modal title={m.settings_mfa_recovery_reveal_title()} {onclose}>
    <p class="text-dim mb-4 text-sm">{m.settings_mfa_recovery_reveal_hint()}</p>
    <!-- One click selects every code, ready to copy. -->
    <div
      class="border-border bg-surface-2 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-dashed p-4 select-all">
      {#each codes as code (code)}
        <p class="text-center font-mono text-sm tracking-wider tabular-nums">
          {groupCode(code)}
        </p>
      {/each}
    </div>
    <div class="mt-4 flex flex-col gap-2">
      <button class="btn btn-ghost w-full" onclick={copyAllCodes}>
        <Icon name={recoveryCopied ? "check" : "link"} class="h-4 w-4" />
        {recoveryCopied
          ? m.common_copied()
          : m.settings_mfa_recovery_copy_all()}
      </button>
      <button class="btn btn-ghost w-full" onclick={downloadCodes}>
        <Icon name="download" class="h-4 w-4" />
        {m.settings_mfa_recovery_download()}
      </button>
      <button class="btn btn-primary w-full" onclick={onclose}>
        {m.settings_mfa_recovery_acknowledge()}
      </button>
    </div>
  </Modal>
{/if}
