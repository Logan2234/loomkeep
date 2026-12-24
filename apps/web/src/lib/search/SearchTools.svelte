<script lang="ts">
  import { MEDIA_TYPE_OPTIONS } from "#lib/constants/media-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { Domain, type MediaType } from "@loomkeep/shared/enums";
  import type { SearchSelection } from "./search-selection.svelte.js";

  // Above a domain's results in the V2: its filter, or how many there are,
  // and the way into selecting several.
  let {
    domain,
    mediaType = $bindable(),
    bookMode = $bindable(),
    count,
    selection,
  }: {
    domain: Domain;
    mediaType: MediaType | undefined;
    bookMode: "title" | "isbn";
    /** Null until the search answers. */
    count: number | null;
    selection: SearchSelection;
  } = $props();
</script>

<div class="mb-5 flex min-h-10 items-center gap-3">
  {#if domain === Domain.MEDIA}
    <SegmentedControl
      options={[{ value: "ALL", label: m.common_all() }, ...MEDIA_TYPE_OPTIONS]}
      value={mediaType ?? "ALL"}
      onChange={(value) =>
        (mediaType = value === "ALL" ? undefined : (value as MediaType))}
      label={m.creator_work_type()} />
  {:else if domain === Domain.BOOKS}
    <SegmentedControl
      options={[
        { value: "title", label: m.common_title() },
        { value: "isbn", label: m.book_isbn() },
      ]}
      value={bookMode}
      onChange={(value) => (bookMode = value as "title" | "isbn")}
      label={m.search_by()} />
  {:else if count}
    <p class="text-dim">
      {count === 1
        ? m.search_result_count_one()
        : m.search_result_count_many({ count: formatNumber(count) })}
    </p>
  {/if}
  {#if count}
    <button
      type="button"
      class="btn-icon ml-auto h-9 w-9 {selection.active
        ? 'bg-surface-2 text-fg'
        : ''}"
      title={m.library_select_start()}
      aria-label={m.library_select_start()}
      aria-pressed={selection.active}
      onclick={() => (selection.active ? selection.exit() : selection.start())}>
      <Icon name="circle-check" class="h-5 w-5" />
    </button>
  {/if}
</div>
