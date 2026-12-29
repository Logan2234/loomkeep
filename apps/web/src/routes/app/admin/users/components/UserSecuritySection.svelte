<script lang="ts">
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import {
    getAdminUserSessions,
    revokeAdminUserSession,
    revokeAllAdminUserSessions,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { securityEventLabels } from "#lib/constants/security-events.js";
  import {
    formatDate,
    formatDateTime,
    formatNumber,
    formatRelative,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { deviceName } from "#lib/admin/device-name.js";
  import { PUSH_PLATFORM_LABELS } from "../account-labels";
  import { PANEL, PANELS, panelTitle, row } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const security = $derived(detail.security);

  const SECURITY_EVENT_LABELS = securityEventLabels();

  const DAY_TIME: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  };

  let showRevokeAllConfirm = $state(false);

  const sessionsQuery = createApiQuery(() => ({
    key: keys.admin.userSessions(user.id),
    fetch: () => getAdminUserSessions(user.id),
  }));

  const sessions = $derived(sessionsQuery.data ?? []);

  const revokeMut = createApiMutation(() => ({
    mutate: (sessionId: string) => revokeAdminUserSession(user.id, sessionId),
    invalidates: invalidate.adminUserSessions(user.id),
  }));

  const revokeAllMut = createApiMutation(() => ({
    mutate: () => revokeAllAdminUserSessions(user.id),
    onSuccess: () => {
      showRevokeAllConfirm = false;
    },
    invalidates: invalidate.adminUserSessions(user.id),
  }));
</script>

{#snippet revokeAll()}
  <button
    type="button"
    class="text-danger underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current"
    onclick={() => (showRevokeAllConfirm = true)}>
    {m.admin_user_log_out_all()}
  </button>
{/snippet}

<div class={PANELS}>
  <div class={PANEL}>
    {@render panelTitle(m.admin_user_login())}
    <dl class="divide-border divide-y">
      {@render row(
        m.admin_user_factor_totp(),
        user.secondFactors.includes("TOTP")
          ? m.admin_user_on()
          : m.common_disabled(),
        user.secondFactors.includes("TOTP") ? "text-success" : "text-dim",
      )}
      {@render row(
        m.admin_user_factor_email(),
        user.secondFactors.includes("EMAIL")
          ? m.admin_user_on()
          : m.common_disabled(),
        user.secondFactors.includes("EMAIL") ? "text-success" : "text-dim",
      )}
      {@render row(
        m.admin_user_passkeys(),
        formatNumber(security.passkeys),
        security.passkeys ? "text-success" : "text-dim",
      )}
      {@render row(
        m.admin_user_passwordless(),
        security.passwordless ? m.admin_user_on() : m.common_disabled(),
        security.passwordless ? "text-fg" : "text-dim",
      )}
      {@render row(
        m.admin_user_recovery_codes(),
        formatNumber(security.recoveryCodesLeft),
      )}
    </dl>
  </div>

  <div class={PANEL}>
    {@render panelTitle(
      m.admin_users_access(),
      sessionsQuery.data?.length,
      sessions.length > 1 ? revokeAll : undefined,
    )}
    <div class="p-0">
      {#if sessionsQuery.error}
        <QueryErrorBanner
          class="mb-2"
          message={sessionsQuery.error}
          queryKey={keys.admin.userSessions(user.id)} />
      {/if}
      {#if sessionsQuery.loading}
        <div class="space-y-2">
          {#each { length: 2 } as _, i (i)}
            <div class="skeleton h-12 rounded-lg"></div>
          {/each}
        </div>
      {:else if sessions.length > 0}
        <ul class="divide-border mb-0 space-y-0 divide-y">
          {#each sessions as s (s.id)}
            <li
              class="border-border flex min-h-14 items-center gap-3 rounded-none border border-x-0 border-y-0 px-0 py-2 not-first:border-t">
              <Icon name="monitor" class="text-soft h-4.75 w-4.75 shrink-0" />

              <div class="min-w-0 flex-1">
                <p
                  class="text-fg truncate text-xs text-[0.95rem] font-semibold"
                  title={s.userAgent}>
                  {deviceName(s.userAgent)}
                </p>
                <p class="text-soft text-sm">
                  {m.admin_user_session_active({
                    date: formatDateTime(s.lastUsedAt, DAY_TIME),
                  })}
                </p>
              </div>
              <button
                onclick={() => revokeMut.mutate(s.id)}
                disabled={revokeMut.loading && revokeMut.variables === s.id}
                aria-label={m.admin_users_revoke_session()}
                class="text-dim hover:bg-danger/10 hover:text-danger shrink-0 rounded-lg p-1.5 transition-colors disabled:opacity-50">
                <Icon name="x" class="h-4.5 w-4.5" />
              </button>
            </li>
          {/each}
        </ul>
      {:else if !sessionsQuery.error}
        <p class="text-dim text-sm">{m.admin_users_no_sessions()}</p>
      {/if}
    </div>
  </div>

  <div class="{PANEL} md:row-span-2">
    {@render panelTitle(m.admin_user_devices())}
    {#if security.devices.length || security.pushSubscriptions.length}
      <ul class="divide-border divide-y">
        {#each security.devices as device (device.id)}
          <li
            class="flex min-h-12 items-center gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <Icon name="monitor" class="text-soft h-4.75 w-4.75 shrink-0" />

            <span
              class="min-w-0 flex-1 truncate font-semibold"
              title={device.userAgent}>
              {deviceName(device.userAgent)}
            </span>
            <span class="text-soft text-sm whitespace-nowrap">
              {m.admin_user_device_seen({
                when: formatRelative(device.lastSeenAt),
              })}
            </span>
          </li>
        {/each}
        {#each security.pushSubscriptions as push (push.id)}
          <li
            class="flex min-h-12 items-center gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {PUSH_PLATFORM_LABELS[push.platform]()}
              </span>
              {#if push.userAgent}
                <span class="text-soft block truncate text-sm">
                  {deviceName(push.userAgent)}
                </span>
              {/if}
            </span>
            <span class="text-soft text-sm whitespace-nowrap">
              {formatDate(push.createdAt)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-soft px-0 py-1.5 text-sm">
        {m.admin_user_devices_empty()}
      </p>
    {/if}
  </div>

  <div class={PANEL}>
    {@render panelTitle(m.admin_user_api_keys())}
    {#if security.apiKeys.length}
      <ul class="divide-border divide-y">
        {#each security.apiKeys as key (key.id)}
          <li
            class="flex min-h-12 items-center gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <span class="min-w-0 flex-1">
              <span class="text-fg block truncate font-semibold">
                {key.name}
              </span>
              <span class="timecode text-soft text-sm">
                lk_…{key.suffix}
              </span>
            </span>
            <span class="text-soft text-sm whitespace-nowrap">
              {key.lastUsedAt
                ? m.admin_user_api_key_used({
                    when: formatRelative(key.lastUsedAt),
                  })
                : m.admin_user_api_key_never()}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-soft px-0 py-1.5 text-sm">
        {m.admin_user_api_keys_empty()}
      </p>
    {/if}
  </div>

  <div class="{PANEL} md:col-span-1">
    {@render panelTitle(m.admin_user_security_events())}
    {#if security.events.length}
      <ul class="divide-border divide-y">
        {#each security.events as event (event.id)}
          <li
            class="flex min-h-11.5 items-center justify-between gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <span class="min-w-0">
              {SECURITY_EVENT_LABELS[event.type]}
            </span>
            <span class="timecode text-soft text-sm whitespace-nowrap">
              {formatDateTime(event.createdAt, DAY_TIME)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-soft px-0 py-1.5 text-sm">
        {m.admin_user_security_events_empty()}
      </p>
    {/if}
  </div>
</div>

{#if showRevokeAllConfirm}
  <ConfirmationModal
    title={m.admin_users_revoke_all_title()}
    person={{ seed: user.username, url: user.avatarUrl }}
    message={m.admin_users_revoke_all_message({ name: user.displayName })}
    confirmLabel={m.admin_users_revoke_all_confirm()}
    danger
    busy={revokeAllMut.loading}
    onConfirm={() => revokeAllMut.mutate()}
    onCancel={() => (showRevokeAllConfirm = false)} />
{/if}
