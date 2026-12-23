<script lang="ts">
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import {
    deleteAdminUser,
    resendAdminUserVerification,
    sendAdminUserPasswordReset,
    createAdminUserPasswordResetUrl,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Modal from "#lib/ui/Modal.svelte";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
  import { goto } from "$app/navigation";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { type ModerationLegalBasis } from "@loomkeep/shared/enums";
  import DeleteUserModal from "./DeleteUserModal.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);

  let showDeleteModal = $state(false);

  const verifyMut = createApiMutation(() => ({
    mutate: () => resendAdminUserVerification(user.id),
    successToast: m.admin_users_verification_resent(),
    errorToast: true,
  }));

  const resetMut = createApiMutation(() => ({
    mutate: () => sendAdminUserPasswordReset(user.id),
    successToast: m.admin_users_reset_link_sent(),
    errorToast: true,
  }));

  let resetUrl = $state("");

  const resetCopied = new CopyFeedback();

  const resetUrlMut = createApiMutation(() => ({
    mutate: () => createAdminUserPasswordResetUrl(user.id),
    onSuccess: ({ url }) => (resetUrl = url),
    errorToast: true,
  }));

  const deleteMut = createApiMutation(() => ({
    mutate: (args: {
      displayName: string;
      reasonText: string;
      legalBasis: ModerationLegalBasis;
      tosClause: string;
    }) =>
      deleteAdminUser(user.id, {
        reasonText: args.reasonText,
        legalBasis: args.legalBasis,
        tosClause: args.tosClause,
      }),
    onSuccess: (_data, args) => {
      showDeleteModal = false;
      toast.success(m.admin_users_deleted({ name: args.displayName }));
      void goto("/app/admin/users");
    },
    invalidates: invalidate.adminUsers(),
    coveredFields: ["reasonText", "legalBasis", "tosClause"],
  }));

  function openDeleteModal() {
    deleteMut.reset();
    showDeleteModal = true;
  }
</script>

<div class="flex flex-wrap gap-2">
  <button
    onclick={() => verifyMut.mutate()}
    disabled={verifyMut.loading || user.emailVerified}
    class="btn btn-ghost btn-sm">
    {verifyMut.loading
      ? m.common_sending()
      : m.settings_resend_verification_email()}
  </button>
  {#if appConfig.mailConfigured}
    <button
      onclick={() => resetMut.mutate()}
      disabled={resetMut.loading}
      class="btn btn-ghost btn-sm">
      {resetMut.loading ? m.common_sending() : m.admin_users_send_reset()}
    </button>
  {:else}
    <button
      onclick={() => resetUrlMut.mutate()}
      disabled={resetUrlMut.loading}
      class="btn btn-ghost btn-sm">
      {m.admin_users_create_reset_link()}
    </button>
  {/if}
  {#if user.id === auth.user?.id}
    <p class="text-dim w-full text-xs">
      {m.admin_users_self_delete_hint()}
    </p>
  {:else}
    <button onclick={openDeleteModal} class="btn btn-danger btn-sm">
      {m.settings_delete_account_modal_title()}
    </button>
  {/if}
</div>

{#if resetUrl}
  <Modal
    title={m.admin_users_reset_link_title()}
    onclose={() => {
      resetUrl = "";
      resetCopied.reset();
    }}>
    <p class="text-dim text-sm">
      {m.admin_users_reset_link_body({ name: user.displayName })}
    </p>
    <!-- Selectable: copying needs HTTPS, which these instances may lack. -->
    <input
      class="input mt-3 w-full font-mono text-xs"
      aria-label={m.admin_users_reset_link_title()}
      readonly
      value={resetUrl}
      onfocus={(e) => e.currentTarget.select()} />
    <div class="mt-4 flex justify-end">
      <button
        type="button"
        class="btn btn-primary"
        onclick={() => resetCopied.copy(resetUrl, true)}>
        {resetCopied.value ? m.common_link_copied() : m.common_copy_link()}
      </button>
    </div>
  </Modal>
{/if}

{#if showDeleteModal}
  <DeleteUserModal
    username={user.username}
    displayName={user.displayName}
    busy={deleteMut.loading}
    error={deleteMut.error}
    fieldErrors={deleteMut.fieldErrors}
    onConfirm={({ reasonText, legalBasis, tosClause }) =>
      deleteMut.mutate({
        displayName: user.displayName,
        reasonText,
        legalBasis,
        tosClause,
      })}
    onCancel={() => (showDeleteModal = false)} />
{/if}
