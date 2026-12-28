<script lang="ts">
  import type { GhostSwitchImpactDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Avatar from "../ui/Avatar.svelte";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";

  // Becoming a Figurant applies at once (followers removed, lists made
  // private): shared by Settings › Privacy and the welcome tour so both show
  // the live counts before the switch.
  let {
    impact,
    loading,
    onconfirm,
    onclose,
  }: {
    impact: GhostSwitchImpactDto;
    loading: boolean;
    onconfirm: () => void;
    onclose: () => void;
  } = $props();

  const changes = $derived(
    [
      {
        label: m.settings_ghost_followers(),
        count: impact.followersToRemove,
      },
      {
        label: m.settings_ghost_requests(),
        count: impact.outgoingFollowsToCancel,
      },
      { label: m.settings_ghost_lists(), count: impact.listsToDowngrade },
    ].filter(({ count }) => count > 0),
  );
  const CARD_CLASS =
    "bg-bg flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl px-2.5 py-4 text-center";
  const followers = $derived(impact.followersToRemove);
</script>

<Modal title={m.settings_privacy_ghost_title()} {onclose}>
  <div class="flex flex-col gap-4">
    <div class="flex items-stretch gap-2.5">
      <div class={CARD_CLASS}>
        <Avatar
          seed={auth.user?.username ?? ""}
          url={auth.user?.avatarUrl}
          size={46} />
        <p class="mt-1 max-w-full truncate font-bold">
          {auth.user?.displayName}
        </p>
        <p class="text-dim text-sm text-balance">
          {followers === 0
            ? m.settings_ghost_now_none()
            : followers === 1
              ? m.settings_ghost_now_one()
              : m.settings_ghost_now_many({ count: followers })}
        </p>
      </div>
      <Icon
        name="arrow-right"
        class="text-dim h-5.5 w-5.5 shrink-0 self-center" />
      <div class={CARD_CLASS}>
        <span
          class="bg-surface-2 grid h-11.5 w-11.5 place-items-center rounded-xl">
          <Icon name="mask" class="h-6 w-6" />
        </span>
        <p class="mt-1 font-bold">{m.settings_ghost_after_title()}</p>
        <p class="text-dim text-sm text-balance">
          {m.settings_ghost_after()}
        </p>
      </div>
    </div>
    {#if changes.length > 0}
      <dl class="bg-bg divide-surface-2 divide-y rounded-[14px] px-3.5">
        {#each changes as { label, count } (label)}
          <div class="flex min-h-11.5 items-center justify-between gap-3">
            <dt>{label}</dt>
            <dd class="font-bold tabular-nums">{count}</dd>
          </div>
        {/each}
      </dl>
    {/if}
    <p class="text-soft flex gap-3 text-sm">
      <Icon name="refresh" class="text-dim mt-0.5 h-4.5 w-4.5 shrink-0" />
      {m.settings_ghost_back()}
    </p>
  </div>
  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button
        type="button"
        class="btn btn-ghost"
        disabled={loading}
        onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-danger"
        disabled={loading}
        onclick={onconfirm}>
        {m.settings_privacy_become_ghost()}
      </button>
    </div>
  {/snippet}
</Modal>
