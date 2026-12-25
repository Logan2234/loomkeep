<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { formatNumber } from "#lib/ui/format.js";

  // A bulk action running over everything the filters match, batch by batch.
  let {
    done,
    total,
    stopping,
    onStop,
  }: {
    done: number;
    total: number;
    /** Asked to stop: the batch under way ends first. */
    stopping: boolean;
    onStop: () => void;
  } = $props();
</script>

<div
  class="pointer-events-none fixed inset-x-3 bottom-36 z-50 flex justify-center md:bottom-24">
  <div
    role="status"
    class="border-border bg-surface text-fg pointer-events-auto flex items-center gap-3 rounded-2xl border py-1.5 pr-1.5 pl-4 shadow-2xl shadow-black/25">
    <span class="font-mono text-sm font-bold tabular-nums">
      {m.library_bulk_progress({
        done: formatNumber(done),
        total: formatNumber(total),
      })}
    </span>
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      disabled={stopping}
      onclick={onStop}>
      {stopping ? m.library_bulk_stopping() : m.library_bulk_stop()}
    </button>
  </div>
</div>
