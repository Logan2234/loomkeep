<script lang="ts">
  import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { DATE_MEDIUM_OPTIONS, formatDate } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";

  // The dates a film was seen again, each one removable.
  let {
    replays,
    disabled,
    onRemove,
  }: {
    replays: LibraryEntryDto["replays"];
    disabled: boolean;
    onRemove: (id: string) => void;
  } = $props();
</script>

<h3 class="text-dim mt-4 text-sm font-semibold">{m.media_rewatches()}</h3>
<ul>
  {#each replays as replay (replay.id)}
    <li class="flex min-h-10 items-center gap-2">
      <span class="flex-1">
        {formatDate(replay.finishedAt, DATE_MEDIUM_OPTIONS)}
      </span>
      <button
        type="button"
        class="btn-icon"
        aria-label={m.media_delete_rewatch()}
        title={m.media_delete_rewatch()}
        {disabled}
        onclick={() => onRemove(replay.id)}>
        <Icon name="x" class="h-4 w-4" />
      </button>
    </li>
  {/each}
</ul>
