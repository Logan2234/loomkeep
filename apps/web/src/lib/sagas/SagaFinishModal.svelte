<script lang="ts">
  // Confirms finishing every work of a saga that is already out. One request
  // per work, in the saga's order, so each counts exactly as if finished from
  // its own page.
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import type { Invalidation } from "#lib/api/invalidations.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    sagaUnfinished,
    type SagaFinishing,
    type SagaMemberView,
  } from "#lib/sagas/saga.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { joinMeta } from "#lib/ui/format.js";
  import { getLocale } from "#lib/paraglide/runtime.js";

  let {
    title,
    members,
    finishing,
    invalidates,
    onclose,
  }: {
    title: string;
    members: SagaMemberView[];
    finishing: SagaFinishing;
    /** The lists showing these works; refetched even after a failure. */
    invalidates: Invalidation;
    onclose: () => void;
  } = $props();

  // Settled once: the works finished along the way leave `members`.
  // svelte-ignore state_referenced_locally
  const works = sagaUnfinished(members);
  const dropped = works.filter((x) => x.dropped).map((x) => x.title);
  let done = $state(0);

  const finishMut = createApiMutation(() => ({
    mutate: async () => {
      done = 0;
      let updated = 0;
      for (const work of works) {
        if (await finishing.finish(work)) updated++;
        done++;
      }
      return updated;
    },
    invalidates,
    successToast: (updated: number) =>
      joinMeta(
        updated === 1
          ? m.library_bulk_done_one({ count: updated })
          : m.library_bulk_done_many({ count: updated }),
        updated < works.length
          ? m.library_bulk_skipped({ count: works.length - updated })
          : null,
      ),
    onSuccess: onclose,
  }));
</script>

<Modal title={finishing.label} description={title} {onclose}>
  <div class="flex flex-col gap-3">
    {#if finishMut.error}
      <Banner variant="error">{finishMut.error}</Banner>
    {/if}
    <p>
      {works.length === 1
        ? m.library_saga_finish_one({
            title: works[0].title,
            status: finishing.status,
          })
        : m.library_saga_finish_many({
            count: works.length,
            status: finishing.status,
          })}
    </p>
    {#if dropped.length > 0}
      <p class="font-semibold">
        {m.library_saga_finish_dropped({
          titles: new Intl.ListFormat(getLocale()).format(dropped),
        })}
      </p>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button type="button" class="btn btn-ghost" onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={finishMut.loading}
        onclick={() => finishMut.mutate()}>
        {finishMut.loading
          ? m.library_bulk_progress({ done, total: works.length })
          : m.common_confirm()}
      </button>
    </div>
  {/snippet}
</Modal>
