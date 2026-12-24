<script lang="ts">
  import type { BookSagaDto } from "#lib/api/generated/contracts.js";
  import { upsertBookEntry } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import SagaBlock from "#lib/sagas/SagaBlock.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import {
    bookSagaMember,
    bookSagaWords,
    type SagaMemberView,
  } from "#lib/sagas/saga.js";
  import type { BookStatus } from "@loomkeep/shared/enums";

  let {
    saga,
    sagaKey,
    sourceId,
    entryStatus,
  }: {
    saga: BookSagaDto;
    /** The series query's key, refetched once a volume is added. */
    sagaKey: readonly unknown[];
    sourceId: string;
    /** The viewed book's live status, ahead of the series' own copy. */
    entryStatus: BookStatus | null;
  } = $props();

  const members = $derived(
    saga.members.map((member) =>
      member.sourceId === sourceId
        ? { ...member, status: entryStatus }
        : member,
    ),
  );

  function save(view: SagaMemberView, status: BookStatus) {
    const x = members.find((member) => member.sourceId === view.id)!;
    return upsertBookEntry({
      source: x.source,
      sourceId: x.sourceId,
      status,
    });
  }

  const addMut = createApiMutation(() => ({
    mutate: (view: SagaMemberView) => save(view, "TO_READ"),
    invalidates: invalidate.libraryEntry(sagaKey),
    errorToast: true,
  }));
</script>

<SagaBlock
  title={saga.title}
  members={members.map(bookSagaMember)}
  currentId={sourceId}
  currentSeen={entryStatus === "READ"}
  adding={addMut.loading}
  onAdd={(view) => addMut.mutate(view)}
  finishing={{
    ...bookSagaWords(),
    finish: (view) => save(view, "READ").then(() => true),
  }}
  invalidates={invalidate.libraryEntry(sagaKey)}
  addButton={m.book_status_to_read()}
  addLabel={(title) => m.book_saga_add_label({ title })} />
