<script lang="ts">
  import DateField from "#lib/ui/DateField.svelte";
  import type { Plan, Role } from "@loomkeep/shared/enums";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import {
    adjustAdminUserXp,
    updateAdminUserPlan,
    updateAdminUserRole,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import { ACQUISITION_SOURCE_LABELS } from "#lib/constants/acquisition-sources.js";
  import {
    DATE_LONG_OPTIONS,
    formatDate,
    formatNumber,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { levelForXp } from "@loomkeep/shared/rules";
  import Switch from "#lib/ui/Switch.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import UserAlerts from "./UserAlerts.svelte";
  import { PANEL, PANELS, panelTitle, row } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const journey = $derived(detail.journey);
  const v2 = isUiV2();

  const longDate = (iso: string) => formatDate(iso, DATE_LONG_OPTIONS);
  // The terms are versioned by their date.
  const termsVersion = (version: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(version) ? longDate(version) : version;
  const ownRole = $derived(user.id === auth.user?.id && user.role === "ADMIN");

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
</script>

{#if !v2}<UserAlerts {detail} />{/if}

<div class={PANELS}>
  <div class={PANEL}>
    {@render panelTitle(
      v2 ? m.admin_user_settings() : m.admin_users_identity(),
    )}
    <div class="divide-border divide-y">
      {#if v2}
        <div class="flex min-h-13 items-center justify-between gap-2">
          <span class="font-semibold">{m.admin_users_administrator()}</span>
          <Switch
            label={m.admin_users_administrator()}
            checked={user.role === "ADMIN"}
            disabled={roleMut.loading || ownRole}
            onChange={(on) => roleMut.mutate(on ? "ADMIN" : "USER")} />
        </div>
      {:else}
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
            disabled={roleMut.loading || ownRole}
            onchange={(e) =>
              roleMut.mutate(e.currentTarget.checked ? "ADMIN" : "USER")} />
        </label>
      {/if}
      {#if ownRole}
        <p class="text-dim v2:px-0 v2:text-sm px-4 py-2 text-xs">
          {m.admin_users_self_demote_hint()}
        </p>
      {/if}
      {#if roleMut.error}
        <p class="text-danger v2:px-0 v2:text-sm px-4 py-2 text-xs">
          {roleMut.error}
        </p>
      {/if}
      {#if isHostedInstance()}
        <div class="v2:px-0 v2:text-base px-4 py-3 text-sm">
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
            <div class="mt-2 flex items-center justify-between gap-2 text-sm">
              <label class="text-dim" for="user-plan-until">
                {m.admin_users_plan_until()}
              </label>
              <DateField
                id="user-plan-until"
                class="v2:w-44"
                label={m.admin_users_plan_until()}
                value={user.planExpiresAt?.slice(0, 10) ?? ""}
                disabled={planMut.loading}
                onchange={setPlanEnd} />
            </div>
            <p class="text-dim v2:text-soft v2:text-sm mt-1 text-xs">
              {m.admin_users_plan_until_hint()}
            </p>
          {/if}
          <p class="text-dim v2:text-soft v2:text-sm mt-1.5 text-xs">
            {m.admin_users_manual_plan()}
          </p>
          {#if planMut.error}
            <p class="text-danger v2:text-sm mt-1.5 text-xs">{planMut.error}</p>
          {/if}
        </div>
      {/if}
      {#if appConfig.gamificationEnabled}
        <div class="v2:px-0 v2:text-base px-4 py-3 text-sm">
          <p class="text-fg timecode font-semibold">
            {v2
              ? m.admin_users_xp()
              : m.admin_users_xp_total({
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
          <p class="text-dim v2:text-soft v2:text-sm mt-1.5 text-xs">
            {m.admin_users_xp_hint()}
          </p>
          {#if xpMut.error}
            <p class="text-danger v2:text-sm mt-1.5 text-xs">{xpMut.error}</p>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  <div class={PANEL}>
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
              date: longDate(journey.onboardedAt),
            })
          : m.admin_user_onboarding_pending(),
        journey.onboardedAt ? "text-fg" : "text-warning",
      )}
      {@render row(
        m.admin_user_terms(),
        journey.acceptedTermsVersion && journey.acceptedTermsAt
          ? m.admin_user_terms_value({
              version: termsVersion(journey.acceptedTermsVersion),
              date: longDate(journey.acceptedTermsAt),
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
