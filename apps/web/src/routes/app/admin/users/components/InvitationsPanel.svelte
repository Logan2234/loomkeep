<script lang="ts">
  import type { Tone } from "#lib/ui/tone.js";
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type {
    AdminInvitationDto,
    AdminInvitationLinkDto,
    AdminInvitationRedeemerDto,
  } from "#lib/api/generated/contracts.js";
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import AdminFilterBar from "../../AdminFilterBar.svelte";
  import {
    getAdminInvitations,
    renewAdminInvitation,
    revokeAdminInvitation,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { AdminInvitationStatus } from "@loomkeep/shared/contracts";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import { SvelteMap } from "svelte/reactivity";
  import { deferUndoable } from "#lib/ui/deferred-action.js";

  let {
    onInvite,
    onRenewed,
    onOpenUser,
  }: {
    onInvite: () => void;
    /** A fresh link was minted — the page shows it in the invite modal. */
    onRenewed: (link: AdminInvitationLinkDto) => void;
    onOpenUser: (user: AdminInvitationRedeemerDto) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  let revoking = $state<AdminInvitationDto | null>(null);
  let renewing = $state<AdminInvitationDto | null>(null);

  const query = $derived(page.url.searchParams.get("invitationQ") ?? "");
  const activeStatus = $derived(
    page.url.searchParams.get("invitationStatus") ?? "",
  );
  const queryKey = $derived(
    keys.admin.invitations({ query, status: activeStatus }),
  );
  function filter(updates: Record<string, string | null>) {
    void goto(withSearchParams(page.url, updates), {
      replace: true,
      reset: false,
    });
  }
  function resetFilters() {
    filter({ invitationQ: null, invitationStatus: null });
  }
  const invitationsQuery = createPagedQuery(() => ({
    key: queryKey,
    fetch: (page) => getAdminInvitations({ page, query, status: activeStatus }),
  }));
  // Shown as revoked while the undo toast shows, then revoked for real.
  const revokedIds = new SvelteMap<string, string>();
  const invitations = $derived(
    invitationsQuery.data.map((invitation) => {
      const revokedAt = revokedIds.get(invitation.id);
      return revokedAt
        ? { ...invitation, status: "revoked" as const, revokedAt }
        : invitation;
    }),
  );

  const renewMut = createApiMutation(() => ({
    mutate: renewAdminInvitation,
    invalidates: invalidate.adminInvitations(),
    errorToast: true,
    onSuccess: (link) => {
      renewing = null;
      onRenewed(link);
    },
  }));

  const revokeMut = createApiMutation(() => ({
    mutate: revokeAdminInvitation,
    onError: (_err: unknown, id: string) => revokedIds.delete(id),
    invalidates: invalidate.adminInvitations(),
    errorToast: true,
  }));

  // After the confirmation, an undo: a revoked link can't be brought back.
  function confirmRevoke() {
    const id = revoking?.id;
    if (!id) return;
    revoking = null;
    deferUndoable({
      message: m.admin_invitations_revoked_toast(),
      hide: () => revokedIds.set(id, new Date().toISOString()),
      restore: () => revokedIds.delete(id),
      commit: () => revokeMut.mutate(id),
    });
  }

  const STATUS: Record<
    AdminInvitationStatus,
    { label: () => string; tone: Tone; outline?: boolean; dot: string }
  > = {
    pending: {
      label: m.common_pending,
      tone: "accent",
      dot: "bg-accent/15 text-accent",
    },
    used: {
      label: m.admin_invitations_status_used,
      tone: "success",
      dot: "bg-success/15 text-success",
    },
    expired: {
      label: m.admin_invitations_status_expired,
      tone: "neutral",
      outline: true,
      dot: "bg-surface-2 text-dim",
    },
    revoked: {
      label: m.admin_invitations_status_revoked,
      tone: "danger",
      dot: "bg-surface-2 text-dim",
    },
  };

  const activeFilters = $derived([
    ...(query
      ? [{ label: query, remove: () => filter({ invitationQ: null }) }]
      : []),
    ...(activeStatus && activeStatus in STATUS
      ? [
          {
            label: STATUS[activeStatus as AdminInvitationStatus].label(),
            remove: () => filter({ invitationStatus: null }),
          },
        ]
      : []),
  ]);

  function dateLine(invitation: AdminInvitationDto): string | null {
    if (invitation.status === "revoked" && invitation.revokedAt) {
      return m.admin_invitations_revoked_on({
        date: formatDate(invitation.revokedAt),
      });
    }
    if (invitation.status === "expired") {
      return m.admin_invitations_expired_on({
        date: formatDate(invitation.expiresAt),
      });
    }
    if (invitation.status === "pending") {
      return m.admin_invitations_expires_on({
        date: formatDate(invitation.expiresAt),
      });
    }
    return null;
  }

  function detailParts(invitation: AdminInvitationDto): string[] {
    const parts: string[] = [];
    if (invitation.maxUses > 1) {
      parts.push(
        m.admin_invitations_places_used({
          used: invitation.useCount,
          max: invitation.maxUses,
        }),
      );
    }
    const dates = dateLine(invitation);
    if (dates) parts.push(dates);
    if (invitation.emailedAt) {
      parts.push(
        m.admin_invitations_emailed_on({
          date: formatDate(invitation.emailedAt),
        }),
      );
    }
    if (invitation.createdByName) {
      parts.push(
        m.admin_invitations_created_by({ name: invitation.createdByName }),
      );
    }
    return parts;
  }

  const renewable = (invitation: AdminInvitationDto) =>
    invitation.status === "pending" || invitation.status === "expired";
</script>

<AdminFilterBar
  count={invitations.length}
  loading={invitationsQuery.loading}
  error={!!invitationsQuery.error}
  active={activeFilters}
  onReset={resetFilters}>
  <input
    class="input min-w-0 flex-1"
    type="search"
    enterkeyhint="search"
    aria-label={m.admin_invitations_search()}
    placeholder={m.admin_invitations_search()}
    value={query}
    oninput={(event) =>
      filter({ invitationQ: event.currentTarget.value || null })} />
  <Combobox
    label={m.admin_all_statuses()}
    values={activeStatus ? [activeStatus] : []}
    options={[
      { value: "", label: m.admin_all_statuses() },
      ...Object.entries(STATUS).map(([value, state]) => ({
        value,
        label: state.label(),
      })),
    ]}
    onChange={(values) => filter({ invitationStatus: values[0] || null })} />
</AdminFilterBar>
{#if invitationsQuery.error}
  <div transition:fade={{ duration: reduced ? 0 : 120 }}>
    <QueryErrorBanner message={invitationsQuery.error} {queryKey} />
  </div>
{:else if invitationsQuery.loading}
  <div
    transition:fade={{ duration: reduced ? 0 : 120 }}
    class="card h-48 {reduced ? '' : 'animate-pulse'}">
  </div>
{:else if invitations.length === 0}
  <div transition:fade={{ duration: reduced ? 0 : 120 }}>
    <EmptyState>
      <div
        class="bg-accent/10 text-accent mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full">
        <Icon name="send" class="h-5 w-5" />
      </div>
      <p class="font-display text-fg text-lg font-bold">
        {activeFilters.length
          ? m.admin_no_matches()
          : m.admin_invitations_empty_title()}
      </p>
      <p class="mx-auto mt-1 max-w-sm text-sm">
        {activeFilters.length
          ? m.admin_invitations_filtered_empty()
          : m.admin_invitations_empty_body()}
      </p>
      {#if activeFilters.length}<button
          class="btn btn-ghost mt-5"
          onclick={resetFilters}>
          {m.admin_filters_reset()}
        </button>{:else}
        <button type="button" class="btn btn-primary mt-5" onclick={onInvite}>
          <Icon name="plus" class="h-4 w-4" />
          {m.admin_invitations_invite()}
        </button>{/if}
    </EmptyState>
  </div>
{:else}
  <ul
    transition:fade={{ duration: reduced ? 0 : 120 }}
    class="card setting-list divide-border divide-y">
    {#each invitations as invitation (invitation.id)}
      {@const status = STATUS[invitation.status]}
      <li
        animate:flip={{ duration: reduced ? 0 : 160 }}
        in:fade|global={{ duration: reduced ? 0 : 140 }}
        class="flex items-start gap-3 px-4 py-3.5 transition-opacity max-[359px]:flex-wrap {invitation.status ===
          'revoked' || invitation.status === 'expired'
          ? 'opacity-100 '
          : ''}">
        <span
          class="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full {status.dot}">
          <Icon name={invitation.email ? "mail" : "link"} class="h-4 w-4" />
        </span>

        <div class="min-w-0 flex-1 max-[359px]:basis-[calc(100%-3.5rem)]">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              class="text-fg truncate font-semibold max-lg:wrap-anywhere max-lg:whitespace-normal">
              {invitation.email ??
                invitation.label ??
                m.admin_invitations_shared_link()}
            </span>
            {#if invitation.email && invitation.label}
              <span class="text-dim truncate text-sm">
                · {invitation.label}
              </span>
            {/if}
            <Pill tone={status.tone}>
              {status.label()}
            </Pill>
          </div>

          <p class="text-dim mt-0.5 flex flex-wrap gap-x-1.5 text-xs">
            {#each detailParts(invitation) as part, index (index)}
              <!-- Each separator rides with the part after it, so a wrapped
                   line never starts on a lone dot. -->
              <span class="tabular-nums">
                {#if index > 0}<span aria-hidden="true">·</span>{/if}
                {part}
              </span>
            {/each}
          </p>

          {#if invitation.redeemedBy.length > 0}
            <ul
              class="mt-2 flex flex-wrap items-center gap-1"
              aria-label={m.admin_invitations_redeemed_by()}>
              {#each invitation.redeemedBy as user (user.id)}
                <li>
                  <button
                    type="button"
                    class="text-dim hover:text-fg hover:bg-surface-2 inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-xs font-semibold transition-colors"
                    onclick={() => onOpenUser(user)}>
                    <Avatar
                      seed={user.username}
                      url={user.avatarUrl}
                      size={20} />
                    {user.displayName}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>

        {#if renewable(invitation)}
          <div
            class="flex shrink-0 items-center gap-1 max-[359px]:ml-auto"
            role="group"
            aria-label={m.admin_invitations_actions()}>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              disabled={renewMut.loading}
              aria-label={m.admin_invitations_renew()}
              title={m.admin_invitations_renew()}
              onclick={() => (renewing = invitation)}>
              <Icon
                name="refresh"
                class="h-3.5 w-3.5 {renewMut.loading &&
                renewMut.variables === invitation.id &&
                !reduced
                  ? 'animate-spin'
                  : ''}" />
              <span class="hidden sm:inline">
                {m.admin_invitations_renew()}
              </span>
            </button>
            {#if invitation.status === "pending"}
              <button
                type="button"
                class="btn-icon hover:text-danger"
                aria-label={m.admin_invitations_revoke()}
                title={m.admin_invitations_revoke()}
                onclick={() => (revoking = invitation)}>
                <Icon name="x" class="h-4 w-4" />
              </button>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>

  {#if invitationsQuery.hasNextPage}
    <LoadMoreButton
      query={invitationsQuery}
      class="btn btn-ghost mt-4 w-full" />
  {/if}
{/if}

{#if revoking}
  <ConfirmationModal
    title={m.admin_invitations_revoke_title()}
    icon="mail"
    message={m.admin_invitations_revoke_identified({
      invitation:
        revoking.email ?? revoking.label ?? m.admin_invitations_shared_link(),
    })}
    confirmLabel={m.admin_invitations_revoke()}
    danger
    onConfirm={confirmRevoke}
    onCancel={() => (revoking = null)} />
{/if}

{#if renewing}
  <ConfirmationModal
    title={m.admin_invitations_renew_title()}
    icon="refresh"
    message={m.admin_invitations_renew_warning() +
      (renewing.email
        ? " " + m.admin_invitations_renew_email({ email: renewing.email })
        : "")}
    confirmLabel={m.admin_invitations_renew()}
    busy={renewMut.loading}
    onConfirm={() => renewing && renewMut.mutate(renewing.id)}
    onCancel={() => (renewing = null)} />
{/if}
