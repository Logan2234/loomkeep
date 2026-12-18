<script lang="ts">
  // The detail pages' tracking mutations behind buttons, for their own spec:
  // the entry shows as tracked or not, as a page would show it.
  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";

  let {
    entry,
    work = "probe",
    remove,
    upsert,
  }: {
    entry: { id: string } | null;
    work?: string;
    remove: (entryId: string) => Promise<unknown>;
    upsert: () => Promise<unknown>;
  } = $props();

  const tracking = createEntryTrackingMutations({
    detailKey: () => [work],
    detail: () => ({}),
    entryId: (): string | undefined => shown?.id,
    upsert: () => upsert(),
    update: () => Promise.resolve(),
    remove: (entryId) => remove(entryId),
  });
  const shown = $derived.by(() => tracking.shown(entry));
</script>

<p>{shown ? "Tracked" : "Untracked"}</p>
<button type="button" onclick={tracking.remove}>Remove</button>
<button type="button" onclick={() => tracking.addMut.mutate()}>Add</button>
<button type="button" onclick={tracking.keep}>Keep</button>
