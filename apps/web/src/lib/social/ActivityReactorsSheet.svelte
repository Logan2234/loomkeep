<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import type {
    ActivityReactionsDto,
    ActivityReactorDto,
  } from "#lib/api/generated/contracts.js";
  import type { Emote } from "@loomkeep/shared/enums";
  import { getActivityReactors } from "#lib/api/activity.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { EMOTE_GLYPHS } from "@loomkeep/shared/catalog";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { formatNumber } from "#lib/ui/format.js";

  let {
    eventId,
    counts,
    onclose,
  }: {
    eventId: string;
    counts: ActivityReactionsDto["counts"];
    onclose: () => void;
  } = $props();

  const titleId = $props.id();
  let tab = $state<Emote | "ALL">("ALL");

  const reactors = createApiQuery(() => ({
    key: keys.social.activityReactors(eventId),
    fetch: () => getActivityReactors(eventId),
  }));

  const total = $derived(counts.reduce((sum, c) => sum + c.count, 0));
  const shown = $derived(
    (reactors.data ?? []).filter((r) => tab === "ALL" || r.emote === tab),
  );
</script>

{#snippet tabButton(value: Emote | "ALL", label: string)}
  <button
    type="button"
    role="tab"
    aria-selected={tab === value}
    class={`rounded-[11px] px-3.5 py-2 text-[0.9375rem] font-semibold tabular-nums transition-[background-color,color,transform] duration-150 active:scale-95 ${
      tab === value
        ? "bg-fg text-bg"
        : "bg-surface-2 hover:bg-(--surface-2-hover)"
    }`}
    onclick={() => (tab = value)}>
    {label}
  </button>
{/snippet}

{#snippet count()}
  <span
    class="text-dim ml-1 font-sans text-base font-normal tracking-normal tabular-nums">
    {formatNumber(total)}
  </span>
{/snippet}

{#snippet person(user: ActivityReactorDto["user"], emote: Emote)}
  <!-- A Figurant is a pseudonym, with no profile to open. -->
  <svelte:element
    this={user.username ? "a" : "div"}
    href={user.username ? profilePath(user.username) : undefined}
    class="group/reactor flex items-center gap-4 rounded-xl px-2.5 py-2 transition-colors duration-150 {user.username
      ? 'hover:bg-hover'
      : ''}"
    onclick={user.username ? onclose : undefined}>
    <span class="relative shrink-0">
      <Avatar
        seed={user.username ?? user.displayName}
        url={user.avatarUrl}
        size={44} />
      <span
        class="bg-surface absolute -right-2 -bottom-1.5 grid h-6 w-6 place-items-center rounded-full text-[0.9375rem]"
        aria-hidden="true">
        {EMOTE_GLYPHS[emote]}
      </span>
    </span>
    <span class="flex min-w-0 flex-1 flex-col leading-snug">
      <span class="truncate font-semibold">{user.displayName}</span>
      {#if user.username}
        <span class="text-soft truncate text-sm">@{user.username}</span>
      {/if}
    </span>
    {#if user.username}
      <Icon
        name="chevron-right"
        class="text-dim h-4 w-4 transition-transform duration-150 group-hover/reactor:translate-x-0.5" />
    {/if}
  </svelte:element>
{/snippet}

{#snippet body()}
  <div class="flex flex-col gap-3 max-md:px-5 max-md:pt-1 max-md:pb-6">
    {#if layout.compact}
      <h2 id={titleId} class="font-display text-[1.375rem] font-bold">
        {m.activity_reactors_title()}
        {@render count()}
      </h2>
    {/if}
    <div class="flex flex-wrap gap-2" role="tablist">
      {@render tabButton("ALL", m.activity_reactors_all())}
      {#each counts as { emote, count } (emote)}
        {@render tabButton(
          emote,
          `${EMOTE_GLYPHS[emote]} ${formatNumber(count)}`,
        )}
      {/each}
    </div>

    <div role="tabpanel">
      <ul class="-mx-2.5 flex flex-col">
        {#if reactors.loading}
          {#each counts.slice(0, 3) as { emote } (emote)}
            <li class="flex items-center gap-2.5 py-2">
              <span class="skeleton h-[30px] w-[30px] rounded-full"></span>
              <span class="skeleton h-3.5 w-28 rounded"></span>
            </li>
          {/each}
        {/if}
        {#each shown as { user, emote } (user.id)}
          <li>
            {@render person(user, emote)}
          </li>
        {/each}
      </ul>
    </div>
  </div>
{/snippet}

{#if layout.compact}
  <Drawer {onclose} labelledby={titleId}>
    {@render body()}
  </Drawer>
{:else}
  <Modal title={m.activity_reactors_title()} badge={count} {onclose}>
    {@render body()}
  </Modal>
{/if}
