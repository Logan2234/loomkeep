<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
  import type { Tone } from "#lib/ui/tone.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import { getAdminUserExport } from "#lib/api/client.js";
  import { openConversation } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import AvatarLightbox from "#lib/ui/AvatarLightbox.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { downloadBlob, datedFilename } from "#lib/ui/download.js";
  import { m } from "#lib/paraglide/messages.js";
  import { profilePath } from "@loomkeep/shared/rules";
  import { useQueryClient } from "@tanstack/svelte-query";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const queryClient = useQueryClient();
  const v2 = isUiV2();

  const roles = $derived([
    ...(user.role === "ADMIN" ? [m.admin_users_administrator()] : []),
    ...(isHostedInstance() && user.plan === "PREMIUM"
      ? [m.common_premium()]
      : []),
  ]);
  const states = $derived<{ tone: Tone; label: string }[]>([
    ...(user.secondFactors.length
      ? [{ tone: "success" as const, label: m.admin_user_state_two_factor() }]
      : []),
    ...(user.emailVerified
      ? []
      : [{ tone: "neutral" as const, label: m.admin_user_state_unverified() }]),
    ...(user.onboarded
      ? []
      : [{ tone: "warning" as const, label: m.admin_user_state_onboarding() }]),
  ]);

  let avatarLightbox = $state(false);

  const messageMut = createApiMutation(() => ({
    mutate: () => openConversation(user.username),
    onSuccess: (conversation) => {
      queryClient.setQueryData(
        keys.chat.conversation(conversation.id),
        conversation,
      );
      chat.show(conversation.id);
    },
    errorToast: true,
  }));

  const exportMut = createApiMutation(() => ({
    mutate: () => getAdminUserExport(user.id),
    onSuccess: (data) => {
      downloadBlob(
        JSON.stringify(data, null, 2),
        "application/json",
        datedFilename(`loomkeep-export-${user.username}`, "json"),
      );
    },
  }));
</script>

<header
  class="border-border v2:border-b-0 v2:pb-0 v2:items-center v2:gap-4.5 flex flex-wrap items-start gap-4 border-b pb-5">
  <button
    type="button"
    aria-label={m.admin_users_enlarge_avatar()}
    onclick={() => (avatarLightbox = true)}
    class="relative shrink-0 cursor-zoom-in">
    <Avatar seed={user.username} url={user.avatarUrl} size={64} />
    {#if user.online}
      <span
        class="bg-success border-bg absolute right-0 bottom-0 h-4 w-4 rounded-full border-2"
        title={m.common_online()}></span>
    {/if}
  </button>
  <div class="min-w-0 flex-1">
    <h1
      class="font-display v2:text-[1.75rem] v2:leading-tight text-2xl font-extrabold text-balance">
      {user.displayName}
    </h1>
    {#if v2}
      <p class="text-soft mt-1 break-words">
        @{user.username}, {user.email}
      </p>
      {#if roles.length || states.length}
        <p class="my-1.5 flex flex-wrap gap-1.5">
          {#each roles as role (role)}
            <Pill tone="accent">{role}</Pill>
          {/each}
          {#each states as state (state.label)}
            <Pill tone={state.tone}>{state.label}</Pill>
          {/each}
        </p>
      {/if}
      <a href={profilePath(user.username)} class="link-accent font-semibold">
        {m.admin_users_public_profile()}
      </a>
    {:else}
      <p class="text-dim text-sm break-words">
        @{user.username} · {user.email}
        ·
        <a href={profilePath(user.username)} class="link-accent">
          {m.admin_users_public_profile()}
        </a>
      </p>
      <div class="mt-2 flex flex-wrap gap-1.5">
        {#if user.role === "ADMIN"}
          <Pill tone="accent" small>
            {m.common_admin()}
          </Pill>
        {/if}
        {#if isHostedInstance() && user.plan === "PREMIUM"}
          <Pill tone="warning" small>
            {m.common_premium()}
          </Pill>
        {/if}
        {#if !user.emailVerified}
          <span
            class="border-border text-dim rounded-full border px-1.5 py-0.5 text-[0.6rem] font-bold uppercase">
            {m.admin_users_unverified()}
          </span>
        {/if}
        {#if user.secondFactors.length}
          <Pill tone="success" outline small>
            {m.admin_users_second_factor()}
          </Pill>
        {/if}
        {#if !user.onboarded}
          <Pill tone="warning" outline small>
            {m.admin_users_onboarding_badge()}
          </Pill>
        {/if}
      </div>
    {/if}
  </div>
  <div class="v2:self-center flex flex-wrap gap-2">
    {#if appConfig.chatEnabled && user.id !== auth.user?.id}
      <button
        type="button"
        onclick={() => messageMut.mutate()}
        disabled={messageMut.loading}
        title={m.chat_write_to({ name: user.displayName })}
        class="btn btn-ghost btn-sm v2:h-9.5 v2:min-h-0 v2:px-3.5">
        <Icon name="message" class="h-3.5 w-3.5" />
        {m.profile_message()}
      </button>
    {/if}
    <button
      type="button"
      onclick={() => exportMut.mutate()}
      disabled={exportMut.loading}
      class="btn btn-ghost btn-sm v2:h-9.5 v2:min-h-0 v2:px-3.5">
      <Icon name="download" class="h-3.5 w-3.5" />
      {m.admin_users_export()}
    </button>
    <a
      href="/app/admin/communications?tab=push&email={encodeURIComponent(
        user.email,
      )}"
      class="btn btn-ghost btn-sm v2:h-9.5 v2:min-h-0 v2:px-3.5">
      <Icon name="bell" class="h-3.5 w-3.5" />
      {m.admin_users_push_test()}
    </a>
  </div>
</header>
{#if exportMut.error}
  <p class="text-danger mt-2 text-xs">{exportMut.error}</p>
{/if}

{#if avatarLightbox}
  <AvatarLightbox
    seed={user.username}
    url={user.avatarUrl}
    onClose={() => (avatarLightbox = false)} />
{/if}
