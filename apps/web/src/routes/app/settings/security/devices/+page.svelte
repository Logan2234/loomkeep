<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import type { SessionDto } from "#lib/api/generated/contracts.js";
  import { page } from "$app/state";
  import {
    getSessions,
    revokeOtherSessions,
    revokeSession,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { formatRelative } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { deviceLabel } from "@loomkeep/shared/rules";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import SettingsSection from "../../components/SettingsSection.svelte";

  function deviceIcon(userAgent: SessionDto["userAgent"]): IconName {
    return /iPhone|iPad|Android/.test(userAgent ?? "")
      ? "smartphone"
      : "monitor";
  }

  const sessionsQuery = createApiQuery(() => ({
    key: keys.sessions.all(),
    fetch: getSessions,
  }));
  // This device first, then the rest by last activity: spotting the one you
  // don't recognise is a comparison, and it only works from a fixed anchor.
  const sessions = $derived(
    [...(sessionsQuery.data ?? [])].sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return (
        new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime()
      );
    }),
  );
  const loading = $derived(sessionsQuery.loading);
  const error = $derived(sessionsQuery.error);

  // Confirmation modal, either for one session or for "all other devices".
  type Target =
    { kind: "one"; session: SessionDto } | { kind: "others" } | null;
  let confirmTarget = $state<Target>(null);

  const revokeMut = createApiMutation(() => ({
    mutate: () =>
      confirmTarget?.kind === "one"
        ? revokeSession(confirmTarget.session.id)
        : revokeOtherSessions(),
    invalidates: invalidate.sessions(),
    onSuccess: () => (confirmTarget = null),
  }));

  function confirmRevoke() {
    if (!confirmTarget) return;
    revokeMut.mutate();
  }

  const currentSession = $derived(
    sessions.find((session) => session.isCurrent),
  );
  const otherSessions = $derived(
    sessions.filter((session) => !session.isCurrent),
  );

  const nameOf = (session: SessionDto) =>
    deviceLabel(session.userAgent, m.settings_sessions_device) ??
    m.settings_sessions_unknown_device();
  // One line per browser: the same one signs in again and again.
  const devices = $derived.by(() => {
    const groups: { label: string; sessions: SessionDto[] }[] = [];
    for (const session of otherSessions) {
      const label = nameOf(session);
      const group = groups.find((g) => g.label === label);
      if (group) group.sessions.push(session);
      else groups.push({ label, sessions: [session] });
    }
    return groups;
  });
</script>

{#snippet device(session: SessionDto, label: string | null)}
  {@const active = m.settings_devices_active({
    when: formatRelative(session.lastUsedAt),
  })}
  <span class="setting-mark {label ? '' : 'bg-transparent!'}">
    {#if label}
      <Icon name={deviceIcon(session.userAgent)} class="text-soft h-5 w-5" />
    {/if}
  </span>
  <div class="min-w-0 flex-1">
    {#if label}<p class="truncate font-semibold">{label}</p>{/if}
    <p class="text-dim text-sm">{active}</p>
  </div>
  <button
    type="button"
    class="btn-icon hover:text-danger shrink-0"
    aria-label={m.settings_devices_disconnect_one({
      device: label ?? active,
    })}
    title={m.settings_sessions_disconnect()}
    onclick={() => (confirmTarget = { kind: "one", session })}>
    <Icon name="logout" class="h-5 w-5" />
  </button>
{/snippet}

<SettingsSection slug="security/devices">
  {#if loading}
    <CardRowSkeleton count={3} />
  {:else if error}
    <p class="text-danger text-sm">{error}</p>
  {:else}
    {#if currentSession}
      <h2 class="setting-title mb-3">
        {m.settings_sessions_current_device()}
      </h2>

      <section
        class="bg-btn/13 mb-10 overflow-hidden rounded-[18px] border border-transparent">
        <div
          class="border-l-accent flex items-center gap-4 border-l-0 p-4 px-4.5">
          <span class="setting-mark">
            <Icon
              name={deviceIcon(currentSession.userAgent)}
              class="text-accent h-5 w-5 shrink-0" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-2 font-semibold">
              <span class="truncate">
                {deviceLabel(
                  currentSession.userAgent,
                  m.settings_sessions_device,
                ) ?? m.settings_sessions_unknown_device()}
              </span>
            </p>

            <p class="text-soft text-sm">{m.settings_devices_online()}</p>
          </div>
        </div>
      </section>
    {/if}

    {#if otherSessions.length > 0}
      <div class="mb-3 flex justify-between gap-3 max-sm:flex-col sm:items-end">
        <div>
          <h2 class="setting-title">{m.settings_sessions_others()}</h2>
          <p class="text-soft mt-0.5 text-[0.9375rem]">
            {m.settings_sessions_others_hint()}
          </p>
        </div>
        <div
          id="sessions-revoke-all"
          use:flashAnchor={{
            anchor: "sessions-revoke-all",
            hash: page.url.hash,
          }}
          class="shrink-0 rounded-xl">
          <button
            type="button"
            class="btn btn-danger btn-sm"
            onclick={() => (confirmTarget = { kind: "others" })}>
            {m.settings_devices_disconnect_all()}
          </button>
        </div>
      </div>
      <ul class="setting-list">
        {#each devices as { label, sessions: signIns } (label)}
          <li class="p-0!">
            {#if signIns.length === 1}
              <div class="flex items-center gap-4 p-4">
                {@render device(signIns[0], label)}
              </div>
            {:else}
              <details class="group">
                <summary
                  class="hover:bg-surface-2 flex cursor-pointer list-none items-center gap-4 rounded-[inherit] p-4 transition-colors [&::-webkit-details-marker]:hidden">
                  <span class="setting-mark">
                    <Icon
                      name={deviceIcon(signIns[0].userAgent)}
                      class="text-soft h-5 w-5" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-semibold">{label}</span>
                    <span class="text-dim block text-sm">
                      {m.settings_devices_many({
                        count: signIns.length,
                        when: formatRelative(signIns[0].lastUsedAt),
                      })}
                    </span>
                  </span>
                  <Icon
                    name="chevron-down"
                    class="text-dim h-4.5 w-4.5 shrink-0 transition-[rotate] duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <ul class="pb-2">
                  {#each signIns as session (session.id)}
                    <li class="flex items-center gap-4 px-4 py-1.5">
                      {@render device(session, null)}
                    </li>
                  {/each}
                </ul>
              </details>
            {/if}
          </li>
        {/each}
      </ul>
    {:else if currentSession}
      <EmptyState
        class="mb-3"
        art="shield"
        title={m.settings_empty_devices_title()}>
        <p class="text-sm">{m.settings_empty_devices_body()}</p>
      </EmptyState>
    {:else}
      <EmptyState art="shield" title={m.settings_empty_devices_title()}>
        <p class="text-sm">{m.settings_empty_devices_body()}</p>
      </EmptyState>
    {/if}
  {/if}

  {#if confirmTarget}
    <Modal
      title={confirmTarget.kind === "others"
        ? m.settings_sessions_disconnect_others_title()
        : m.settings_sessions_disconnect_one_title()}
      onclose={() => (confirmTarget = null)}>
      <div class="flex flex-col gap-3">
        <p class="text-dim text-sm">
          {#if confirmTarget.kind === "others"}
            {m.settings_sessions_disconnect_others_description()}
          {:else}
            {m.settings_sessions_disconnect_one_description()}
          {/if}
        </p>
        {#if revokeMut.error}
          <p class="text-danger text-sm">{revokeMut.error}</p>
        {/if}
        <div class="mt-2 flex justify-end gap-2">
          <button
            type="button"
            class="btn btn-ghost"
            onclick={() => (confirmTarget = null)}>
            {m.common_cancel()}
          </button>
          <button
            type="button"
            class="btn btn-danger"
            disabled={revokeMut.loading}
            onclick={confirmRevoke}>
            <BusyLabel
              busy={revokeMut.loading}
              busyLabel={m.settings_sessions_disconnecting()}>
              {m.settings_sessions_disconnect()}
            </BusyLabel>
          </button>
        </div>
      </div>
    </Modal>
  {/if}
</SettingsSection>
