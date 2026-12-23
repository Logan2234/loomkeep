<script lang="ts">
  import type { SagaMemberDto } from "#lib/api/generated/contracts.js";
  import { listLibrarySagas, upsertLibraryEntry } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import SagasView, { type SagaListFilters } from "#lib/sagas/SagasView.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import {
    librarySagasView,
    mediaSagaMember,
    mediaSagaWords,
    type SagaMemberView,
  } from "#lib/sagas/saga.js";
  import type { EntryStatus, MediaType } from "@loomkeep/shared/enums";
  import type { Snippet } from "svelte";

  let { modeSwitch }: { modeSwitch: Snippet } = $props();

  // The works behind the rows, for "add" to know their source and type.
  const works = new Map<string, SagaMemberDto>();

  const toRequest = (f: SagaListFilters) => ({
    query: f.query,
    types: f.types as MediaType[],
    sort: f.sort,
    order: f.order,
  });

  async function load(f: SagaListFilters) {
    const sagas = await listLibrarySagas(toRequest(f));
    for (const saga of [
      ...sagas.inProgress,
      ...sagas.waiting,
      ...sagas.finished,
    ])
      for (const work of saga.members) works.set(work.sourceId, work);
    return librarySagasView(sagas, mediaSagaMember, () => m.media_movies());
  }

  function save(member: SagaMemberView, status: EntryStatus) {
    const work = works.get(member.id)!;
    return upsertLibraryEntry({
      source: work.source,
      sourceId: work.sourceId,
      type: work.type,
      status,
    });
  }
</script>

<SagasView
  {modeSwitch}
  icon="tv"
  title={m.common_Media()}
  queryKey={(f) => keys.library.sagas(toRequest(f))}
  {load}
  addKey={["library", "sagas"]}
  onAdd={(member) => save(member, "PLANNED")}
  finishing={{
    ...mediaSagaWords(),
    finish: (member) => save(member, "COMPLETED"),
  }}
  addButton={m.media_status_planned()}
  addLabel={(title) => m.media_saga_add_label({ title })}
  finishedHint={m.media_sagas_finished_hint()}
  empty={m.media_sagas_empty()} />
