<script lang="ts">
  import type { SagaMemberDto } from "#lib/api/generated/contracts.js";
  import { getMediaSaga, upsertLibraryEntry } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import SagaBlock from "#lib/sagas/SagaBlock.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { mediaSagaMember } from "#lib/sagas/saga.js";
  import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";

  let {
    type,
    sourceId,
    entryStatus,
  }: {
    type: MediaType;
    sourceId: string;
    /** The viewed work's live status, ahead of the saga's own copy. */
    entryStatus: EntryStatus | null;
  } = $props();

  // Keyed on whether the work is tracked: tracking it is what ties it to its
  // saga server-side, so that read has to happen again then.
  const sagaKey = $derived(
    keys.media.saga(type, sourceId, entryStatus !== null),
  );

  const sagaQuery = createApiQuery(() => ({
    key: sagaKey,
    fetch: () => getMediaSaga(type, sourceId).then((r) => r.saga),
    enabled: type !== "SERIES",
    keepPreviousData: true,
  }));

  const members = $derived(
    (sagaQuery.data?.members ?? []).map((member) =>
      member.sourceId === sourceId
        ? { ...member, status: entryStatus }
        : member,
    ),
  );

  const addMut = createApiMutation(() => ({
    mutate: (x: SagaMemberDto) =>
      upsertLibraryEntry({
        source: x.source,
        sourceId: x.sourceId,
        type: x.type,
        status: "PLANNED",
      }),
    invalidates: invalidate.shown(sagaKey),
    errorToast: true,
  }));
</script>

<SagaBlock
  title={sagaQuery.data?.title ?? ""}
  members={members.map(mediaSagaMember)}
  currentId={sourceId}
  currentSeen={entryStatus === "COMPLETED"}
  adding={addMut.loading}
  onAdd={(view) => {
    const member = members.find((x) => x.sourceId === view.id);
    if (member) addMut.mutate(member);
  }}
  addButton={m.media_status_planned()}
  addLabel={(title) => m.media_saga_add_label({ title })} />
