<script lang="ts">
  // What is out of the ordinary with an account: suspended, about to be
  // deleted, reminded that it isn't used.
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import {
    cancelAdminUserDeletion,
    reactivateAdminUser,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { DELETION_REASON_LABELS } from "#lib/constants/deletion-reasons.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import {
    DATE_LONG_OPTIONS,
    formatDate,
    formatDateTime,
  } from "#lib/ui/format.js";
  import { toneClasses } from "#lib/ui/tone.js";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);

  const reactivateMut = createApiMutation(() => ({
    mutate: () => reactivateAdminUser(user.id),
    invalidates: invalidate.adminUser(user.id),
    errorToast: true,
  }));

  let showCancelDeletionConfirm = $state(false);

  const cancelDeletionMut = createApiMutation(() => ({
    mutate: () => cancelAdminUserDeletion(user.id),
    invalidates: invalidate.adminUser(user.id),
    successToast: m.admin_users_deletion_cancelled(),
    errorToast: true,
    onSuccess: () => (showCancelDeletionConfirm = false),
  }));
</script>

{#snippet alert(
  icon: IconName,
  tone: "danger" | "warning",
  text: string,
  detail?: string,
  action?: { label: string; busy: boolean; run: () => void },
)}
  <div
    class="v2:gap-3.5 v2:rounded-[14px] v2:border-0 v2:bg-hover v2:px-4 v2:text-base v2:text-fg mb-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm {toneClasses(
      tone,
    )}">
    <Icon
      name={icon}
      class="v2:block hidden h-5 w-5 shrink-0 {tone === 'danger'
        ? 'text-danger'
        : 'text-warning'}" />
    <span class="min-w-0 flex-1">
      <span class={action ? "v2:font-semibold" : ""}>{text}</span>
      {#if detail}
        <span
          class="v2:text-soft v2:mt-0 v2:inline v2:text-base mt-0.5 block text-xs">
          {detail}
        </span>
      {/if}
    </span>
    {#if action}
      <button
        type="button"
        class="btn btn-ghost btn-sm shrink-0"
        disabled={action.busy}
        onclick={action.run}>
        {action.label}
      </button>
    {/if}
  </div>
{/snippet}

{#if user.suspendedUntil}
  {@render alert(
    "warning",
    "danger",
    m.admin_users_suspended_badge({
      date: formatDateTime(user.suspendedUntil),
    }),
    undefined,
    {
      label: m.admin_users_reactivate(),
      busy: reactivateMut.loading,
      run: () => reactivateMut.mutate(),
    },
  )}
{/if}

{#if user.deletionScheduledFor}
  {@render alert(
    "hourglass",
    "danger",
    m.admin_users_deletion_scheduled({
      date: formatDate(user.deletionScheduledFor, DATE_LONG_OPTIONS),
    }),
    isHostedInstance()
      ? user.deletionReason
        ? m.admin_users_deletion_reason({
            reason: DELETION_REASON_LABELS[user.deletionReason](),
          })
        : m.admin_users_deletion_reason_none()
      : undefined,
    {
      label: m.settings_delete_account_cancel(),
      busy: cancelDeletionMut.loading,
      run: () => (showCancelDeletionConfirm = true),
    },
  )}
{/if}

{#if user.inactivityWarningSentAt}
  {@render alert(
    "info",
    "warning",
    m.admin_users_inactivity_reminder({
      date: formatDate(user.inactivityWarningSentAt, DATE_LONG_OPTIONS),
    }),
  )}
{/if}

{#if showCancelDeletionConfirm}
  <ConfirmationModal
    title={m.settings_delete_account_cancel()}
    person={{ seed: user.username, url: user.avatarUrl }}
    message={m.admin_users_deletion_cancel_message({ name: user.displayName })}
    confirmLabel={m.settings_delete_account_cancel()}
    busy={cancelDeletionMut.loading}
    onConfirm={() => cancelDeletionMut.mutate()}
    onCancel={() => (showCancelDeletionConfirm = false)} />
{/if}
