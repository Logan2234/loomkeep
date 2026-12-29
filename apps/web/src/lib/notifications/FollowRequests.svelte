<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  // Pending follow requests, answered in place: on the bell and on top of
  // the notifications page. An accepted one says so for a moment, then goes.
  import type { FollowRequestDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { acceptFollowRequest, rejectFollowRequest } from "#lib/api/social.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { rowIn, rowOut } from "#lib/notifications/transitions.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { fly } from "svelte/transition";
  import Avatar from "../ui/Avatar.svelte";
  import Icon from "../ui/Icon.svelte";

  let {
    requests,
    onopen,
  }: {
    requests: FollowRequestDto[];
    /** Following a profile link, e.g. so the bell closes behind. */
    onopen?: () => void;
  } = $props();

  const ACCEPTED_SHOWN_MS = 1300;

  const queryClient = useQueryClient();
  const mountedAt = new Date().toISOString();
  let accepted = $state<string[]>([]);

  function removeRequest(id: string) {
    queryClient.setQueryData(
      keys.social.followRequests(),
      (prev: FollowRequestDto[] | undefined) =>
        prev?.filter((r) => r.id !== id),
    );
  }

  const answer = createApiMutation(() => ({
    mutate: ({ id, accept }: { id: string; accept: boolean }) =>
      accept ? acceptFollowRequest(id) : rejectFollowRequest(id),
    onSuccess: (_: void, { id, accept }: { id: string; accept: boolean }) => {
      if (!accept) return removeRequest(id);
      accepted = [...accepted, id];
      setTimeout(() => {
        removeRequest(id);
        accepted = accepted.filter((a) => a !== id);
      }, ACCEPTED_SHOWN_MS);
    },
    errorToast: true,
  }));
</script>

<ul>
  {#each requests as req (req.id)}
    <li
      in:rowIn={{ flash: req.createdAt > mountedAt }}
      out:rowOut
      class="row-flash">
      {#if accepted.includes(req.id)}
        <p
          in:fly={{ x: 8, duration: prefersReducedMotion() ? 0 : 200 }}
          class="text-success flex items-center gap-2.5 px-3.5 py-4.5 text-sm font-semibold">
          <Icon name="check" class="h-4 w-4" />
          {m.notif_follows_you_now({ name: req.user.displayName })}
        </p>
      {:else}
        <div class="flex items-center gap-4 px-3.5 py-3 max-[359px]:gap-3">
          <a href={profilePath(req.user.username)} onclick={onopen}>
            <Avatar
              seed={req.user.username}
              url={req.user.avatarUrl}
              size={40} />
          </a>
          <div class="min-w-0 flex-1">
            <a
              href={profilePath(req.user.username)}
              onclick={onopen}
              class="block truncate text-base font-bold hover:underline">
              {req.user.displayName}
            </a>

            <p class="text-dim text-sm">{m.notif_request_follow()}</p>
          </div>
          <button
            type="button"
            aria-label={undefined}
            disabled={answer.loading}
            onclick={() => answer.mutate({ id: req.id, accept: true })}
            class="btn btn-primary h-9 shrink-0 px-3.5 text-sm max-[359px]:w-11 max-[359px]:px-0">
            <!-- No room for the word beside a name on the smallest phones. -->
            <Icon name="check" class="h-4.5 w-4.5 min-[360px]:hidden" />
            <span class="max-[359px]:sr-only">{m.common_accept()}</span>
          </button>
          <button
            type="button"
            aria-label={m.common_reject()}
            disabled={answer.loading}
            onclick={() => answer.mutate({ id: req.id, accept: false })}
            class="text-dim hover:text-fg hover:bg-surface-2 -ml-2 grid h-9 w-9 shrink-0 place-items-center rounded-[10px] transition-colors duration-150 disabled:opacity-50">
            <Icon name="x" class="h-4 w-4" />
          </button>
        </div>
      {/if}
    </li>
  {/each}
</ul>
