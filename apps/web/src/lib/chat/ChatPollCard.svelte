<script lang="ts">
  import type {
    MessageDto,
    MessagePollDto,
  } from "#lib/api/generated/contracts.js";
  import { votePoll } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { upsertMessage, type MessagePages } from "#lib/chat/chat-cache.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { scale } from "svelte/transition";

  let {
    message,
    poll,
    writable,
  }: {
    message: MessageDto;
    poll: MessagePollDto;
    /** Voting needs a conversation still open to writing. */
    writable: boolean;
  } = $props();

  const queryClient = useQueryClient();
  const total = $derived(
    poll.options.reduce((sum, option) => sum + option.voters.length, 0),
  );

  const votes = $derived(
    total === 1
      ? m.chat_poll_votes_one({ count: total })
      : m.chat_poll_votes_many({ count: total }),
  );
  /** A choice in words then keeps the height of the ones with a poster. */
  const withWorks = $derived(poll.options.some((option) => option.href));
  const reduced = prefersReducedMotion();

  const voteMut = createApiMutation(() => ({
    mutate: (option: string) => votePoll(message.id, option),
    onSuccess: (updated) =>
      queryClient.setQueryData<MessagePages>(
        keys.chat.messages(message.conversationId),
        (data) => upsertMessage(data, updated),
      ),
    errorToast: true,
  }));
</script>

{#if isUiV2()}
  <div class="bg-surface-2 text-fg w-84 max-w-full rounded-[20px] p-4">
    <p class="font-display mb-2 text-xl leading-6 font-extrabold text-balance">
      {poll.question}
    </p>
    {#each poll.options as option (option.id)}
      {@const share = total
        ? Math.round((option.voters.length / total) * 100)
        : 0}
      {@const mine = poll.myVote === option.id}
      <button
        type="button"
        class="group bg-surface relative mt-2 flex w-full items-center gap-3 overflow-hidden rounded-[13px] pr-3 text-left transition-[filter,scale] duration-150 enabled:hover:brightness-112 enabled:active:scale-[0.98] disabled:cursor-default motion-reduce:transition-none {withWorks
          ? 'h-16.5 pl-2.25'
          : 'min-h-13 py-2 pl-4'}"
        aria-pressed={mine}
        disabled={!writable || voteMut.loading}
        onclick={() => voteMut.mutate(option.id)}>
        <span
          class="absolute inset-y-0 left-0 transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none {mine
            ? 'bg-btn/30'
            : 'bg-btn/13'}"
          style:width={`${share}%`}></span>
        {#if option.href}
          <span class="relative w-8 shrink-0 overflow-hidden rounded-[5px]">
            <Poster
              src={option.imageUrl}
              title={option.text}
              alt=""
              caption={false} />
          </span>
        {:else if withWorks}
          <span
            class="bg-surface-2 text-dim relative grid h-12 w-8 shrink-0 place-items-center rounded-[5px]">
            <Icon name="message" class="h-4 w-4" />
          </span>
        {/if}
        <b
          class="relative line-clamp-2 min-w-0 flex-1 leading-tight font-semibold">
          {option.text}
        </b>
        {#if option.voters.length > 0}
          <span class="relative flex gap-1" aria-hidden="true">
            {#each option.voters as voter (voter.id)}
              <span in:scale={{ duration: reduced ? 0 : 200, start: 0.6 }}>
                <Avatar seed={voter.username} url={voter.avatarUrl} size={26} />
              </span>
            {/each}
          </span>
        {/if}
        <b
          class="font-display relative min-w-11 text-right text-lg font-extrabold {share
            ? ''
            : 'text-dim'}">
          {share} %
        </b>
      </button>
    {/each}
    <p class="text-soft mt-3 text-sm">
      {poll.myVote && writable ? m.chat_poll_change({ votes }) : votes}
    </p>
  </div>
{:else}
  <div
    class="border-border bg-surface text-fg flex w-72 max-w-full flex-col gap-2 rounded-2xl border p-3">
    <p
      class="font-display text-[1.05rem] leading-snug font-extrabold text-balance">
      {poll.question}
    </p>
    {#each poll.options as option (option.id)}
      {@const share = total
        ? Math.round((option.voters.length / total) * 100)
        : 0}
      {@const mine = poll.myVote === option.id}
      <button
        type="button"
        class="relative flex w-full items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-left text-sm font-semibold transition-colors duration-150 disabled:cursor-default
        {mine ? 'border-accent' : 'border-border enabled:hover:border-accent'}"
        aria-pressed={mine}
        disabled={!writable || voteMut.loading}
        onclick={() => voteMut.mutate(option.id)}>
        <span
          class="absolute inset-y-0 left-0 transition-[width] duration-500 ease-out motion-reduce:transition-none
          {mine ? 'bg-accent/20' : 'bg-surface-2'}"
          style:width={`${share}%`}></span>
        {#if option.href}
          <span class="relative w-5 shrink-0 overflow-hidden rounded-sm">
            <Poster
              src={option.imageUrl}
              title={option.text}
              alt=""
              caption={false} />
          </span>
        {/if}
        <span class="relative min-w-0 flex-1 truncate">{option.text}</span>
        {#if option.voters.length > 0}
          <span class="relative flex gap-0.5" aria-hidden="true">
            {#each option.voters as voter (voter.id)}
              <Avatar seed={voter.username} url={voter.avatarUrl} size={20} />
            {/each}
          </span>
        {/if}
        <span
          class="text-dim relative font-mono text-xs font-bold tabular-nums">
          {share}%
        </span>
      </button>
    {/each}
    <p class="text-dim text-xs">
      {votes}
    </p>
  </div>
{/if}
