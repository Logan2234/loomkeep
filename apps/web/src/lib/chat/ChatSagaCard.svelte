<script lang="ts">
  import { getMessageSaga } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import type { MessageSagaDto } from "#lib/api/generated/contracts.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let { messageId }: { messageId: string } = $props();

  // Read live: every member's progress moves on after the message is sent.
  const sagaQuery = createApiQuery(() => ({
    key: keys.chat.messageSaga(messageId),
    fetch: () => getMessageSaga(messageId),
  }));
  const saga = $derived(sagaQuery.data);

  type Member = MessageSagaDto["members"][number];
  const doneOf = (member: Member) =>
    member.steps.filter((step) => step === "done").length;
  /** The last work begun or finished; before the first one, none. */
  const placeOf = (member: Member) =>
    member.steps.findLastIndex((step) => step !== "none");

  function whereabouts(member: Member): string {
    const name = member.user.displayName.split(" ")[0];
    const at = placeOf(member) + 1;
    if (at === 0)
      return member.mine
        ? m.chat_saga_you_none()
        : m.chat_saga_they_none({ name });
    if (doneOf(member) === member.steps.length)
      return member.mine
        ? m.chat_saga_you_all()
        : m.chat_saga_they_all({ name });
    return member.mine
      ? m.chat_saga_you_at({ n: at })
      : m.chat_saga_they_at({ name, n: at });
  }
</script>

<!-- The works in order, each member standing under the one they are at. -->
<div class="bg-surface-2 text-fg w-84 max-w-full rounded-[20px] p-4">
  {#if saga}
    <p class="font-display text-xl leading-6 font-extrabold">{saga.title}</p>
    <div class="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pt-1">
      {#each saga.works as work, i (i)}
        {@const here = saga.members.filter((member) => placeOf(member) === i)}
        <div class="w-22 shrink-0 {saga.works.length <= 3 ? 'flex-1' : ''}">
          <svelte:element
            this={work.href ? "a" : "span"}
            href={work.href ?? undefined}
            role={undefined}
            aria-label={work.href
              ? m.chat_saga_open({ title: work.title })
              : undefined}
            title={work.title}
            class="block overflow-hidden rounded-[10px] transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none {work.upcoming
              ? 'opacity-45'
              : ''}"
            onclick={() => work.href && chat.close()}>
            <Poster
              src={work.imageUrl}
              title={work.title}
              alt=""
              caption={false} />
          </svelte:element>
          <span class="flex h-13 items-center justify-center gap-3">
            {#each here as member (member.user.id)}
              <span
                class="grid rounded-[26%] shadow-[0_0_0_2px_var(--surface-2),0_0_0_4px_var(--btn)]"
                title={member.mine ? m.common_you() : member.user.displayName}>
                <Avatar
                  seed={member.user.username}
                  url={member.user.avatarUrl}
                  size={26} />
              </span>
            {/each}
          </span>
        </div>
      {/each}
    </div>
    <p class="mt-1 flex flex-wrap gap-x-1 text-[0.9375rem] leading-snug">
      {#each saga.members as member (member.user.id)}
        <span class={member.mine ? "font-bold" : "text-soft"}>
          {whereabouts(member)}
        </span>
      {/each}
    </p>
  {:else}
    <div class="skeleton h-5 w-2/3 rounded"></div>
    <div class="skeleton mt-3 h-32 rounded-[10px]"></div>
  {/if}
</div>
