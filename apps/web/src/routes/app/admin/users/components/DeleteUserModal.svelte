<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import ModerationStatementFields from "#lib/admin/ModerationStatementFields.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { ModerationLegalBasis } from "@loomkeep/shared/enums";

  let {
    username,
    displayName,
    avatarUrl = null,
    busy,
    error,
    fieldErrors,
    onConfirm,
    onCancel,
  }: {
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    busy: boolean;
    error: string | null;
    fieldErrors: Record<string, string>;
    onConfirm: (args: {
      reasonText: string;
      legalBasis: ModerationLegalBasis;
      tosClause: string;
    }) => void;
    onCancel: () => void;
  } = $props();

  const v2 = isUiV2();

  let confirmText = $state("");
  let reasonText = $state("");
  let legalBasis = $state<ModerationLegalBasis>("TOS_BREACH");
  let tosClause = $state("");

  function close() {
    if (busy) return;
    onCancel();
  }

  function confirm() {
    onConfirm({ reasonText, legalBasis, tosClause });
  }
</script>

<Modal
  title={m.settings_delete_account_modal_title()}
  onclose={close}
  dismissable={!busy}>
  <div>
    {#if v2}
      <div class="flex items-center gap-3">
        <Avatar seed={username} url={avatarUrl} size={42} />
        <div class="min-w-0">
          <p class="truncate font-semibold">{displayName}</p>
          <p class="text-soft truncate text-sm">@{username}</p>
        </div>
      </div>
      <p class="text-soft mt-3">{m.admin_user_delete_intro()}</p>
      <p id="delete-user-confirmation" class="mt-5 text-sm font-semibold">
        {m.admin_user_delete_confirm()}
      </p>
    {:else}
      <p class="text-dim text-sm">
        {m.admin_users_delete_intro()}
        <strong class="text-fg">{displayName}</strong>
        {m.admin_users_delete_warning()}
      </p>
      <p id="delete-user-confirmation" class="text-dim mt-3 text-sm">
        {m.admin_users_confirm_type()}
        <code
          class="bg-surface-2 text-fg rounded px-1.5 py-0.5 text-xs font-bold">
          {username}
        </code>
        {m.admin_confirmation_below()}
      </p>
    {/if}
    <input
      type="text"
      name="confirmation"
      aria-labelledby="delete-user-confirmation"
      bind:value={confirmText}
      disabled={busy}
      placeholder={username}
      class="input v2:mt-1.5 v2:text-base mt-3 text-sm" />

    {#if !v2}
      <p class="text-dim mt-4 text-xs">
        {m.admin_users_statement_description()}
      </p>
    {/if}
    <ModerationStatementFields
      idPrefix="delete"
      bind:reasonText
      bind:legalBasis
      bind:tosClause
      disabled={busy}
      reasonPlaceholder={m.admin_users_reason_placeholder()}
      clausePlaceholder={m.admin_users_clause_placeholder()}
      reasonMargin={v2 ? "mt-5" : "mt-2"}
      factsLabel={v2 ? m.admin_user_delete_facts() : undefined}
      factsHint={v2 ? m.admin_user_delete_facts_hint() : undefined}
      clauseLabel={v2 ? m.admin_user_delete_clause() : undefined} />

    {#if error}
      <Banner variant="error" class="mt-3">{error}</Banner>
    {:else if fieldErrors.reasonText || fieldErrors.legalBasis || fieldErrors.tosClause}
      <Banner variant="error" class="mt-3">
        {fieldErrors.reasonText ??
          fieldErrors.legalBasis ??
          fieldErrors.tosClause}
      </Banner>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button
        type="button"
        class="btn btn-ghost"
        disabled={busy}
        onclick={close}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-danger"
        disabled={busy || confirmText !== username || !reasonText.trim()}
        onclick={confirm}>
        <BusyLabel {busy} busyLabel={m.settings_delete_account_deleting()}>
          {m.admin_users_delete_permanently()}
        </BusyLabel>
      </button>
    </div>
  {/snippet}
</Modal>
