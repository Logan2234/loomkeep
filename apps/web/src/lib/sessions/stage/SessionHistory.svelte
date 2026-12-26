<script
  lang="ts"
  generics="S extends SessionLike, C extends CycleLike, Sum extends SessionSummaryLike<S>, Create extends CreateSessionLike, Update extends UpdateSessionLike">
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import ChatMessageText from "#lib/chat/ChatMessageText.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { formatRuntime } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { fly } from "svelte/transition";
  import type {
    CreateSessionLike,
    CycleLike,
    SessionDomainAdapter,
    SessionLike,
    SessionSummaryLike,
    UpdateSessionLike,
  } from "../session-domain";
  import { groupSessionsByCycle, shortDay } from "../session-presentation";
  import type { SessionFigure } from "./session-figures";
  import type { SessionWeek } from "./week";
  import WeekBars from "./WeekBars.svelte";

  // Every session of a book or a game, by reading or playthrough, under what
  // they add up to.
  let {
    domain,
    entryId,
    title,
    cycles,
    figures,
    week,
    page = $bindable(1),
    onEdit,
    onDelete,
    onClose,
  }: {
    domain: SessionDomainAdapter<S, C, Sum, Create, Update>;
    entryId: string;
    title: string;
    cycles: C[];
    figures: (summary: Sum) => SessionFigure[];
    week: SessionWeek | null;
    page?: number;
    onEdit: (session: S) => void;
    onDelete: (session: S) => void;
    onClose: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const now = new Date();
  let direction = $state(1);

  const query = createApiQuery(() => ({
    key: domain.keys.page(entryId, page),
    fetch: () => domain.api.list(entryId, page),
    keepPreviousData: true,
  }));
  const summary = $derived(query.data ?? null);
  const groups = $derived(
    groupSessionsByCycle(summary?.items ?? [], domain.cycleNumber, (number) =>
      number === null
        ? m.session_cycle_standalone()
        : m.session_cycle_state({
            cycle: domain.messages.cycle(number),
            state: stateOf(number),
          }),
    ),
  );

  const cycleOf = (key: string) =>
    cycles.find((cycle) => String(cycle.number) === key);

  function stateOf(number: number): string {
    switch (cycleOf(String(number))?.status) {
      case "COMPLETED":
        return domain.messages.cycleDone();
      case "DROPPED":
        return m.session_cycle_dropped().toLowerCase();
      default:
        return m.session_cycle_active();
    }
  }

  function countLabel(count: number, minutes: number): string {
    const sessions =
      count === 1 ? m.session_count_one() : m.session_count_many({ count });
    return minutes > 0 ? `${sessions}, ${formatRuntime(minutes)}` : sessions;
  }

  function turn(to: number) {
    direction = to > page ? 1 : -1;
    page = to;
  }
</script>

<Modal {title} wide onclose={onClose}>
  {#if query.error}
    <Banner variant="error">{query.error}</Banner>
  {:else if summary && summary.totalSessions > 0}
    <dl class="flex flex-wrap gap-x-9 gap-y-4">
      {#each figures(summary) as figure (figure.label)}
        <div class="flex flex-col-reverse">
          <dt class="text-dim flex items-center gap-1 text-sm">
            {figure.label}
            {#if figure.hint}
              <Tooltip text={figure.hint} class="inline-flex">
                <button
                  type="button"
                  class="hover:text-fg -my-1 grid h-6 w-6 cursor-default place-items-center transition-colors"
                  aria-label={`${m.common_details()}, ${figure.label}`}>
                  <Icon name="info" class="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            {/if}
          </dt>
          <dd
            class="font-display text-2xl leading-tight font-extrabold tabular-nums">
            {figure.value}
          </dd>
        </div>
      {/each}
    </dl>

    {#if week?.total}
      <div class="mt-4"><WeekBars days={week.days} tall /></div>
    {/if}

    {#key page}
      <div
        in:fly|global={{
          x: reduced ? 0 : direction * 24,
          duration: reduced ? 0 : 200,
        }}>
        {#each groups as group (group.key)}
          {@const cycle = cycleOf(group.key)}
          <section class="mt-7">
            <div class="mb-1 flex items-baseline justify-between gap-4">
              <h4 class="font-bold">
                {#if cycle}
                  <Tooltip text={domain.messages.cycleHelp()}>
                    {group.label}
                  </Tooltip>
                {:else}
                  {group.label}
                {/if}
              </h4>
              <span class="text-dim text-sm tabular-nums">
                {countLabel(
                  cycle?.sessionCount ?? group.sessions.length,
                  cycle?.trackedMinutes ?? group.totalMinutes,
                )}
              </span>
            </div>
            <ul>
              {#each group.sessions as session (session.id)}
                {@const pages = domain.messages.rowLabel(session)}
                <li
                  class="grid grid-cols-[4.75rem_minmax(0,1fr)_auto_2.25rem] items-start gap-x-3 py-1.5 sm:grid-cols-[6rem_minmax(0,1fr)_auto_2.25rem]">
                  <time
                    class="text-dim py-1.5 text-sm"
                    datetime={session.occurredAt}>
                    {shortDay(session.occurredAt, now)}
                  </time>
                  <div class="min-w-0 py-1.5">
                    {#if pages}<p class="tabular-nums">{pages}</p>{/if}
                    {#if session.notes}
                      <div class={pages ? "text-soft text-sm" : ""}>
                        <ChatMessageText text={session.notes} note />
                      </div>
                    {/if}
                  </div>
                  <span class="py-1.5 font-semibold tabular-nums">
                    {#if session.durationMinutes > 0}
                      {formatRuntime(session.durationMinutes)}
                    {/if}
                  </span>
                  <Dropdown placement="bottom-end" class="min-w-48">
                    {#snippet trigger({ open, toggle, onkeydown })}
                      <button
                        type="button"
                        class="text-dim hover:text-fg hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-lg transition-colors"
                        aria-haspopup="menu"
                        aria-expanded={open}
                        aria-label={m.session_actions({
                          date: shortDay(session.occurredAt, now),
                        })}
                        {onkeydown}
                        onclick={toggle}>
                        <Icon name="dots-horizontal" class="h-4.5 w-4.5" />
                      </button>
                    {/snippet}
                    {#snippet children({ close })}
                      <button
                        role="menuitem"
                        type="button"
                        class="menu-item"
                        onclick={() => {
                          close();
                          onEdit(session);
                        }}>
                        <Icon name="edit" class="h-4 w-4" />
                        {m.session_edit()}
                      </button>
                      <button
                        role="menuitem"
                        type="button"
                        class="menu-item menu-item-danger"
                        onclick={() => {
                          close();
                          onDelete(session);
                        }}>
                        <Icon name="trash" class="h-4 w-4" />
                        {m.session_delete()}
                      </button>
                    {/snippet}
                  </Dropdown>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    {/key}

    {#if page > 1 || summary.hasMore}
      <div class="mt-4 flex justify-between gap-2">
        <button
          type="button"
          class="btn btn-ghost"
          disabled={page === 1}
          onclick={() => turn(page - 1)}>
          <Icon name="chevron-left" class="h-4 w-4" />
          {m.session_previous()}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!summary.hasMore}
          onclick={() => turn(page + 1)}>
          {m.session_next()}
          <Icon name="chevron-right" class="h-4 w-4" />
        </button>
      </div>
    {/if}
  {:else if !query.loading}
    <EmptyState compact art={domain.emptyArt}>
      {m.session_history_empty()}
    </EmptyState>
  {/if}
</Modal>
