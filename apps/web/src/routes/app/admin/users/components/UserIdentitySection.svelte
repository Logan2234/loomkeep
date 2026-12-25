<script lang="ts">
  import type { Plan, Role } from "@loomkeep/shared/enums";
  import { toneClasses } from "#lib/ui/tone.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import {
    adjustAdminUserXp,
    cancelAdminUserDeletion,
    reactivateAdminUser,
    updateAdminUserPlan,
    updateAdminUserRole,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import { DELETION_REASON_LABELS } from "#lib/constants/deletion-reasons.js";
  import { ACQUISITION_SOURCE_LABELS } from "#lib/constants/acquisition-sources.js";
  import { formatDate, formatDateTime, formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { levelForXp } from "@loomkeep/shared/rules";
  import { row, panelTitle } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const journey = $derived(detail.journey);

  const roleMut = createApiMutation(() => ({
    mutate: (role: Role) => updateAdminUserRole(user.id, role),
    invalidates: invalidate.adminUser(user.id),
  }));

  const planMut = createApiMutation(() => ({
    mutate: ({
      plan,
      expiresAt = null,
    }: {
      plan: Plan;
      expiresAt?: string | null;
    }) => updateAdminUserPlan(user.id, plan, expiresAt),
    invalidates: invalidate.adminUser(user.id),
  }));

  // A grant ends at the close of the chosen day; empty means no end.
  function setPlanEnd(day: string) {
    planMut.mutate({
      plan: "PREMIUM",
      expiresAt: day ? `${day}T23:59:59.999Z` : null,
    });
  }

  let xpAmount = $state<number | null>(null);

  const xpMut = createApiMutation(() => ({
    mutate: (amount: number) => adjustAdminUserXp(user.id, amount),
    invalidates: invalidate.adminUser(user.id),
    onSuccess: (result) => {
      xpAmount = null;
      toast.success(m.admin_users_xp_done({ xp: formatNumber(result.xp) }));
    },
  }));

  function adjustXp() {
    if (!xpAmount || !Number.isInteger(xpAmount)) return;
    xpMut.mutate(xpAmount);
  }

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

{#if user.suspendedUntil}
  <div
    class="mb-3 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm {toneClasses(
      'danger',
    )}">
    <span>
      {m.admin_users_suspended_until({
        date: formatDateTime(user.suspendedUntil),
      })}
    </span>
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      disabled={reactivateMut.loading}
      onclick={() => reactivateMut.mutate()}>
      {m.admin_users_reactivate()}
    </button>
  </div>
{/if}

{#if user.deletionScheduledFor}
  <div
    class="mb-3 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm {toneClasses(
      'danger',
    )}">
    <span>
      {m.admin_users_deletion_scheduled({
        date: formatDate(user.deletionScheduledFor),
      })}
      {#if isHostedInstance()}
        <span class="mt-0.5 block text-xs">
          {user.deletionReason
            ? m.admin_users_deletion_reason({
                reason: DELETION_REASON_LABELS[user.deletionReason](),
              })
            : m.admin_users_deletion_reason_none()}
        </span>
      {/if}
    </span>
    <button
      type="button"
      class="btn btn-ghost btn-sm shrink-0"
      disabled={cancelDeletionMut.loading}
      onclick={() => (showCancelDeletionConfirm = true)}>
      {m.settings_delete_account_cancel()}
    </button>
  </div>
{/if}

{#if user.inactivityWarningSentAt}
  <p class="mb-3 rounded-lg border px-3 py-2 text-sm {toneClasses('warning')}">
    {m.admin_users_inactivity_reminder()}
    {formatDate(user.inactivityWarningSentAt)}
    {m.admin_users_inactivity_deletion()}
  </p>
{/if}

<div class="grid gap-3 md:grid-cols-2">
  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_users_identity())}
    <div class="divide-border divide-y">
      <label
        class="flex items-center justify-between gap-2 px-4 py-3 text-sm"
        for="role-admin">
        <span class="text-fg font-semibold">
          {m.admin_users_administrator()}
        </span>
        <input
          id="role-admin"
          type="checkbox"
          name="role"
          value="ADMIN"
          class="accent-accent h-4 w-4 shrink-0"
          checked={user.role === "ADMIN"}
          disabled={roleMut.loading ||
            (user.id === auth.user?.id && user.role === "ADMIN")}
          onchange={(e) =>
            roleMut.mutate(e.currentTarget.checked ? "ADMIN" : "USER")} />
      </label>
      {#if user.id === auth.user?.id && user.role === "ADMIN"}
        <p class="text-dim px-4 py-2 text-xs">
          {m.admin_users_self_demote_hint()}
        </p>
      {/if}
      {#if roleMut.error}
        <p class="text-danger px-4 py-2 text-xs">{roleMut.error}</p>
      {/if}
      {#if isHostedInstance()}
        <div class="px-4 py-3 text-sm">
          <div class="flex items-center justify-between gap-2">
            <span class="text-fg font-semibold">
              {m.admin_users_plan()}
            </span>
            <Combobox
              label={m.admin_users_plan()}
              name="plan"
              options={[
                { label: m.admin_users_free(), value: "FREE" },
                { label: m.common_premium(), value: "PREMIUM" },
              ]}
              values={[user.plan]}
              disabled={planMut.loading}
              onChange={(v) => planMut.mutate({ plan: v[0] as Plan })} />
          </div>
          {#if user.plan === "PREMIUM"}
            <label class="mt-2 flex items-center justify-between gap-2 text-sm">
              <span class="text-dim">{m.admin_users_plan_until()}</span>
              <input
                class="input"
                type="date"
                value={user.planExpiresAt?.slice(0, 10) ?? ""}
                disabled={planMut.loading}
                onchange={(event) => setPlanEnd(event.currentTarget.value)} />
            </label>
            <p class="text-dim mt-1 text-xs">
              {m.admin_users_plan_until_hint()}
            </p>
          {/if}
          <p class="text-dim mt-1.5 text-xs">
            {m.admin_users_manual_plan()}
          </p>
          {#if planMut.error}
            <p class="text-danger mt-1.5 text-xs">{planMut.error}</p>
          {/if}
        </div>
      {/if}
      {#if appConfig.gamificationEnabled}
        <div class="px-4 py-3 text-sm">
          <p class="text-fg timecode font-semibold">
            {m.admin_users_xp_total({
              xp: formatNumber(user.xp),
              level: formatNumber(levelForXp(user.xp)),
            })}
          </p>
          <form
            class="mt-2 flex gap-2"
            onsubmit={(e) => {
              e.preventDefault();
              adjustXp();
            }}>
            <input
              type="number"
              step="1"
              inputmode="numeric"
              class="input min-w-0 flex-1"
              aria-label={m.admin_users_xp_amount()}
              placeholder={m.admin_users_xp_amount()}
              bind:value={xpAmount} />
            <button
              type="submit"
              class="btn btn-ghost shrink-0"
              disabled={xpMut.loading ||
                !xpAmount ||
                !Number.isInteger(xpAmount)}>
              {m.admin_users_xp_apply()}
            </button>
          </form>
          <p class="text-dim mt-1.5 text-xs">
            {m.admin_users_xp_hint()}
          </p>
          {#if xpMut.error}
            <p class="text-danger mt-1.5 text-xs">{xpMut.error}</p>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_journey())}
    <dl class="divide-border divide-y">
      {@render row(
        m.admin_user_arrival(),
        user.invitation
          ? [
              user.invitation.createdByName
                ? m.admin_invitations_invited_by({
                    name: user.invitation.createdByName,
                  })
                : m.admin_invitations_invited(),
              user.invitation.label,
            ]
              .filter(Boolean)
              .join(" · ")
          : m.admin_user_open_registration(),
      )}
      {@render row(
        m.admin_user_acquisition(),
        journey.acquisitionSource
          ? journey.acquisitionSourceOther ||
              ACQUISITION_SOURCE_LABELS[journey.acquisitionSource]()
          : m.admin_user_not_given(),
        journey.acquisitionSource ? "text-fg" : "text-dim",
      )}
      {@render row(
        m.admin_user_onboarding(),
        journey.onboardedAt
          ? m.admin_user_onboarding_done({
              date: formatDate(journey.onboardedAt),
            })
          : m.admin_user_onboarding_pending(),
        journey.onboardedAt ? "text-fg" : "text-warning",
      )}
      {@render row(
        m.admin_user_terms(),
        journey.acceptedTermsVersion && journey.acceptedTermsAt
          ? m.admin_user_terms_value({
              version: journey.acceptedTermsVersion,
              date: formatDate(journey.acceptedTermsAt),
            })
          : m.admin_user_not_given(),
      )}
      {@render row(
        m.admin_user_age(),
        journey.ageBracket
          ? m.admin_user_age_value({ bracket: journey.ageBracket })
          : m.admin_user_not_given(),
        journey.ageBracket ? "text-fg" : "text-dim",
      )}
    </dl>
  </div>
</div>

{#if showCancelDeletionConfirm}
  <ConfirmationModal
    title={m.settings_delete_account_cancel()}
    message={m.admin_users_deletion_cancel_message({ name: user.displayName })}
    confirmLabel={m.settings_delete_account_cancel()}
    busy={cancelDeletionMut.loading}
    onConfirm={() => cancelDeletionMut.mutate()}
    onCancel={() => (showCancelDeletionConfirm = false)} />
{/if}
