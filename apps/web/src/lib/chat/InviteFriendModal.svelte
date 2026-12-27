<script lang="ts">
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { keys } from "#lib/api/keys.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    getPersonalInvitation,
    renewPersonalInvitation,
  } from "#lib/api/social.js";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { projector } from "#lib/ui/projector.js";
  import QrCode from "#lib/ui/QrCode.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { canShareLink, shareLink } from "#lib/share/share.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";

  // The member's own sign-up link (SOC-02): whoever signs up with it and the
  // member follow each other.
  let { onclose }: { onclose: () => void } = $props();

  const invitationQuery = createApiQuery(() => ({
    key: keys.social.invitation(),
    fetch: getPersonalInvitation,
  }));
  const invitation = $derived(invitationQuery.data);

  const copyFeedback = new CopyFeedback();
  $effect(() => () => copyFeedback.reset());

  const canShare = canShareLink();

  async function share() {
    if (!invitation) return;
    await shareLink({
      title: m.chat_invite_share_text(),
      url: invitation.url,
    });
  }

  let confirmingRenew = $state(false);
  const renewMut = createApiMutation(() => ({
    mutate: renewPersonalInvitation,
    invalidates: invalidate.personalInvitation(),
    onSuccess: async (result) => {
      confirmingRenew = false;
      if (await copyFeedback.copy(result.url, true))
        toast.success(m.chat_invite_renewed());
    },
  }));
</script>

<Modal title={m.chat_invite_title()} {onclose}>
  {#if invitationQuery.loading}
    <p class="text-dim text-sm">{m.common_loading()}</p>
  {:else if invitationQuery.error || !invitation}
    <p class="text-danger text-sm">{invitationQuery.error}</p>
  {:else if confirmingRenew}
    <p class="text-dim text-sm">{m.chat_invite_renew_confirm()}</p>
    {#if renewMut.error}
      <p class="text-danger mt-2 text-sm">{renewMut.error}</p>
    {/if}
    <div class="mt-5 flex justify-end gap-2">
      <button
        type="button"
        class="btn btn-ghost"
        disabled={renewMut.loading}
        onclick={() => (confirmingRenew = false)}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={renewMut.loading}
        onclick={() => renewMut.mutate()}>
        <BusyLabel busy={renewMut.loading} busyLabel={m.common_regenerating()}>
          {m.chat_invite_renew()}
        </BusyLabel>
      </button>
    </div>
  {:else}
    {#if isUiV2()}
      <div
        class="invitation text-btn-fg mt-1 flex max-sm:flex-col"
        {@attach projector}>
        <div class="flex min-w-0 flex-1 flex-col p-5">
          <span class="text-sm font-medium">
            {m.chat_invite_from({ name: auth.user?.displayName ?? "" })}
          </span>
          <span class="font-display text-3xl leading-tight font-extrabold">
            {m.common_loomkeep()}
          </span>
          <span class="mt-auto pt-4 text-sm leading-snug font-medium">
            {m.chat_invite_mutual()}
          </span>
        </div>
        <div class="stub grid shrink-0 place-items-center p-4">
          <QrCode text={invitation.url} class="h-30 w-30 p-1.5!" />
        </div>
      </div>
    {:else}
      <p class="text-dim text-sm">{m.chat_invite_body()}</p>
      <p
        class="bg-surface-2 mt-4 truncate rounded-lg px-3 py-2.5 font-mono text-xs select-all">
        {invitation.url}
      </p>
    {/if}
    <div class="mt-3 grid gap-2 {canShare ? 'grid-cols-2' : ''}">
      <button
        type="button"
        class="btn btn-primary justify-center"
        onclick={() => copyFeedback.copy(invitation.url, true)}>
        <CopyLabel
          copied={!!copyFeedback.value}
          label={m.common_copy_link()}
          copiedLabel={m.common_link_copied()}
          icon="link" />
      </button>
      {#if canShare}
        <button
          type="button"
          class="btn btn-ghost justify-center"
          onclick={share}>
          <Icon name="share" class="h-4 w-4" />
          {m.chat_invite_share()}
        </button>
      {/if}
    </div>
    <div
      class="text-dim mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>{m.chat_invite_renew_hint()}</span>
      <button
        type="button"
        class="text-accent font-semibold"
        onclick={() => (confirmingRenew = true)}>
        {m.chat_invite_renew()}
      </button>
    </div>
    {#if invitation.joinedCount > 0}
      <p class="timecode mt-3 text-xs">
        {invitation.joinedCount === 1
          ? m.chat_invite_joined_one({ count: invitation.joinedCount })
          : m.chat_invite_joined_many({ count: invitation.joinedCount })}
      </p>
    {/if}
  {/if}
</Modal>

<style>
  /* Notched where the stub tears off: beside the code on a computer, above it
     on a phone. */
  .invitation {
    border-radius: 18px;
    background:
      radial-gradient(
        circle 13rem at var(--beam-x, 20%) var(--beam-y, 0%),
        rgb(255 255 255 / 0.3),
        transparent
      ),
      var(--btn);
  }

  .stub {
    border-top: 2px dashed rgb(26 20 6 / 0.35);
  }

  @media (width >= 40rem) {
    .invitation {
      --stub: 10.5rem;

      mask:
        radial-gradient(
            circle 0.7rem at calc(100% - var(--stub)) 0,
            #0000 98%,
            #000
          )
          top / 100% 51% no-repeat,
        radial-gradient(
            circle 0.7rem at calc(100% - var(--stub)) 100%,
            #0000 98%,
            #000
          )
          bottom / 100% 51% no-repeat;
    }

    .stub {
      width: var(--stub);
      border-top: 0;
      border-left: 2px dashed rgb(26 20 6 / 0.35);
    }
  }
</style>
