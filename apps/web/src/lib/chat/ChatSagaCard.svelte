<script lang="ts">
  import { getMessageSaga } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { MessageSagaDto } from "#lib/api/generated/contracts.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { SagaStep } from "@loomkeep/shared/contracts";

  let { messageId }: { messageId: string } = $props();

  // Read live: every member's progress moves on after the message is sent.
  const sagaQuery = createApiQuery(() => ({
    key: keys.chat.messageSaga(messageId),
    fetch: () => getMessageSaga(messageId),
  }));
  const saga = $derived(sagaQuery.data);
  const columns = $derived(
    `4.75rem repeat(${saga?.works.length ?? 1}, minmax(0, 1fr)) 2rem`,
  );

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

  const STEP_CLASS: Record<SagaStep, string> = {
    done: "bg-accent",
    active:
      "bg-[linear-gradient(90deg,var(--accent)_50%,var(--gauge-off)_50%)]",
    none: "bg-(--gauge-off)",
  };
</script>

{#if isUiV2()}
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
                  title={member.mine
                    ? m.common_you()
                    : member.user.displayName}>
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
{:else}
  <!-- The works in order, then one progress row per member. -->
  <div
    class="border-border bg-surface text-fg flex w-80 max-w-full flex-col gap-2.5 rounded-2xl border p-3 [--gauge-off:var(--surface-2)]">
    {#if saga}
      <div>
        <p class="font-display text-[1.05rem] leading-tight font-extrabold">
          {saga.title}
        </p>
        <p class="text-dim text-xs">
          {DOMAINS[saga.domain].label} · {m.chat_saga_order({
            count: saga.works.length,
          })}
        </p>
      </div>
      <div class="grid items-end gap-1" style:grid-template-columns={columns}>
        <span></span>
        {#each saga.works as work, i (i)}
          {#if work.href}
            <a
              href={work.href}
              class="block overflow-hidden rounded-md transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:ring-2 hover:ring-[var(--accent)] motion-reduce:transition-none
              {work.upcoming ? 'opacity-50' : ''}"
              aria-label={m.chat_saga_open({ title: work.title })}
              title={work.title}
              onclick={() => chat.close()}>
              <Poster
                src={work.imageUrl}
                title={work.title}
                alt=""
                caption={false} />
            </a>
          {:else}
            <span class="overflow-hidden rounded-md" title={work.title}>
              <Poster src={work.imageUrl} title={work.title} caption={false} />
            </span>
          {/if}
        {/each}
        <span></span>
      </div>
      {#each saga.members as member (member.user.id)}
        {@const done = member.steps.filter((step) => step === "done").length}
        <div
          class="grid items-center gap-1"
          style:grid-template-columns={columns}>
          <span class="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
            <Avatar
              seed={member.user.username}
              url={member.user.avatarUrl}
              size={20} />
            <span class="truncate">
              {member.mine ? m.common_you() : member.user.displayName}
            </span>
          </span>
          {#each member.steps as step, i (i)}
            <i class="block h-1.5 rounded-full {STEP_CLASS[step]}"></i>
          {/each}
          <span class="text-dim text-right font-mono text-[0.7rem] font-bold">
            {done}/{member.steps.length}
          </span>
        </div>
      {/each}
    {:else}
      <div class="bg-surface-2 h-4 w-2/3 animate-pulse rounded"></div>
      <div class="bg-surface-2 h-16 animate-pulse rounded"></div>
    {/if}
  </div>
{/if}
