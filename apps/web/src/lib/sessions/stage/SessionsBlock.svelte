<script
  lang="ts"
  generics="S extends SessionLike, C extends CycleLike, Sum extends SessionSummaryLike<S>, Create extends CreateSessionLike, Update extends UpdateSessionLike">
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { notePreview } from "#lib/chat/chat-markdown.js";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import { formatRuntime } from "#lib/ui/format.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { timerMinutes } from "@loomkeep/shared/rules";
  import type { QueryKey } from "@tanstack/svelte-query";
  import type {
    CreateSessionLike,
    CycleLike,
    SessionDomainAdapter,
    SessionLike,
    SessionSummaryLike,
    UpdateSessionLike,
  } from "../session-domain";
  import {
    cycleChoices,
    pagesUpdate,
    type SessionDraft,
  } from "../session-form";
  import { createSessionMutations } from "../session-mutations.svelte.js";
  import {
    localDateInput,
    sessionDateToIso,
    shortDay,
  } from "../session-presentation";
  import type { SessionFigure } from "./session-figures";
  import SessionForm from "./SessionForm.svelte";
  import SessionHistory from "./SessionHistory.svelte";
  import { sessionWeek } from "./week";
  import WeekBars from "./WeekBars.svelte";

  // "Your sessions" on a V2 book or game: the week, the last two, and the
  // windows to add, correct and browse them. The page's own button and timer
  // open them through `add` and `finish`.
  let {
    domain,
    entry,
    title,
    cycles,
    detailKey,
    book,
    figures,
    notice,
  }: {
    domain: SessionDomainAdapter<S, C, Sum, Create, Update>;
    entry: { id: string; status: string };
    /** The work's. */
    title: string;
    cycles: C[];
    detailKey: QueryKey;
    /** A book's pages; left out for a game. */
    book?: { pageCount: number; currentPage: number };
    figures: (summary: Sum) => SessionFigure[];
    /** Why no session can be added. */
    notice?: string | null;
  } = $props();

  const LAST_SESSIONS = 2;
  const now = new Date();

  let adding = $state<{ timed: number | null } | null>(null);
  let editing = $state<S | null>(null);
  let deleting = $state<S | null>(null);
  let browsing = $state(false);
  let page = $state(1);

  const query = createApiQuery(() => ({
    key: domain.keys.page(entry.id, 1),
    fetch: () => domain.api.list(entry.id, 1),
  }));
  const summary = $derived(query.data ?? null);

  const { createMut, finishTimerMut, updateMut, deleteMut } =
    createSessionMutations(
      // svelte-ignore state_referenced_locally
      domain,
      {
        entryId: () => entry.id,
        detailKey: () => detailKey,
        onAdded: () => (adding = null),
        onUpdated: () => (editing = null),
        onRemoved: () => {
          deleting = null;
          page = 1;
        },
        onRestored: () => (page = 1),
      },
    );

  export function add() {
    adding = { timed: null };
  }

  /** The timer stopped: only what it can't know is left to say. */
  export function finish(elapsedSeconds: number) {
    adding = { timed: timerMinutes(elapsedSeconds) };
  }

  function save(draft: SessionDraft) {
    if (adding && adding.timed !== null) {
      finishTimerMut.mutate({
        notes: draft.notes,
        cycleAction: draft.cycleAction,
        ...draft.pages,
      });
      return;
    }
    createMut.mutate({
      durationMinutes: draft.durationMinutes,
      occurredAt: sessionDateToIso(draft.occurredOn),
      notes: draft.notes,
      cycleAction: draft.cycleAction,
      ...draft.pages,
    } as Create);
  }

  function correct(session: S, draft: SessionDraft) {
    updateMut.mutate({
      id: session.id,
      body: {
        durationMinutes: draft.durationMinutes,
        occurredAt: sessionDateToIso(draft.occurredOn),
        notes: draft.notes,
        ...pagesUpdate(draft.pages),
      } as Update,
    });
  }

  const week = $derived(
    summary && sessionWeek(summary, domain.messages.amount),
  );
  const weekNote = $derived(
    summary && summary.weekSessions > 0
      ? [m.session_this_week({ count: summary.weekSessions }), week?.total]
          .filter(Boolean)
          .join(", ")
      : null,
  );
</script>

{#snippet seeAll()}
  {#if (summary?.totalSessions ?? 0) > 0}
    <button
      type="button"
      class="link-accent"
      onclick={() => {
        page = 1;
        browsing = true;
      }}>
      {m.common_view_all()}
    </button>
  {/if}
{/snippet}

<SideBlock title={m.session_yours()} note={weekNote} action={seeAll}>
  {#if query.error}
    <Banner variant="error">{query.error}</Banner>
  {:else if notice}
    <p class="text-soft">{notice}</p>
  {:else if summary && summary.totalSessions === 0}
    <p class="text-soft">{m.session_first_hint()}</p>
  {/if}
  {#if summary && summary.totalSessions > 0}
    {#if week?.total}
      <WeekBars days={week.days} />
    {/if}
    <ul class="mt-3">
      {#each summary.items.slice(0, LAST_SESSIONS) as session (session.id)}
        <li
          class="grid grid-cols-[5rem_minmax(0,1fr)_auto] gap-x-4 py-2.5 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto]">
          <time class="text-dim" datetime={session.occurredAt}>
            {shortDay(session.occurredAt, now)}
          </time>
          <div class="min-w-0">
            <p class="font-semibold">{domain.messages.historyItem(session)}</p>
            {#if session.notes}
              <p class="text-soft line-clamp-2 text-sm">
                {notePreview(session.notes)}
              </p>
            {/if}
          </div>
          {#if session.durationMinutes > 0}
            <span class="font-semibold tabular-nums">
              {formatRuntime(session.durationMinutes)}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</SideBlock>

{#if browsing && !editing}
  <SessionHistory
    {domain}
    entryId={entry.id}
    title={m.session_yours_of({ title })}
    {cycles}
    {figures}
    {week}
    bind:page
    onEdit={(session) => (editing = session)}
    onDelete={(session) => (deleting = session)}
    onClose={() => (browsing = false)} />
{/if}

{#if adding}
  <SessionForm
    title={domain.messages.addShort()}
    {book}
    quickDurations={domain.quickDurations}
    choices={cycleChoices(entry.status, domain.doneStatus, domain.messages)}
    initial={{
      durationMinutes: adding.timed ?? domain.defaultDuration,
      occurredOn: localDateInput(),
      notes: null,
    }}
    timed={adding.timed !== null}
    busy={createMut.loading || finishTimerMut.loading}
    onSubmit={save}
    onClose={() => (adding = null)} />
{:else if editing}
  {@const session = editing}
  <SessionForm
    title={m.session_edit()}
    {book}
    quickDurations={domain.quickDurations}
    initial={{
      ...session,
      occurredOn: localDateInput(new Date(session.occurredAt)),
    }}
    busy={updateMut.loading}
    onSubmit={(draft) => correct(session, draft)}
    onClose={() => (editing = null)} />
{/if}

{#if deleting}
  {@const session = deleting}
  <ConfirmationModal
    title={m.session_delete_title()}
    icon="timer"
    message={m.session_delete_message()}
    confirmLabel={m.session_delete_confirm()}
    danger
    busy={deleteMut.loading}
    onConfirm={() => deleteMut.mutate(session)}
    onCancel={() => (deleting = null)} />
{/if}
