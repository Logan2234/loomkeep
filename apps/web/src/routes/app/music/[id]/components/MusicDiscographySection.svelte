<script lang="ts">
  import type { MusicDiscographyDto } from "#lib/api/generated/contracts.js";
  import { upsertMusicEntry } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { creatorHref } from "#lib/creators/creator-href.js";
  import SagaBlock from "#lib/sagas/SagaBlock.svelte";
  import { musicDiscographyMember } from "#lib/sagas/saga.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { MusicStatus } from "@loomkeep/shared/enums";

  // The album page's discography card (MUS-32): the artist's studio albums
  // drawn as a saga, the album on screen among them.
  let {
    discography,
    discographyKey,
    sourceId,
    entryStatus,
  }: {
    discography: MusicDiscographyDto;
    /** The card's query key, refetched with the library once an album is added. */
    discographyKey: readonly unknown[];
    sourceId: string;
    /** The album on screen's live status, ahead of the card's own copy. */
    entryStatus: MusicStatus | null;
  } = $props();

  const albums = $derived(
    discography.albums.map((album) =>
      album.sourceId === sourceId ? { ...album, status: entryStatus } : album,
    ),
  );
  const artistHref = $derived(
    discography.artist ? creatorHref(discography.artist) : null,
  );

  const addMut = createApiMutation(() => ({
    mutate: (albumId: string) =>
      upsertMusicEntry({
        source: "MUSICBRAINZ",
        sourceId: albumId,
        status: "TO_LISTEN",
      }),
    // The card and every screen showing the library: the album joined it.
    invalidates: invalidate.libraryEntry(discographyKey),
    errorToast: true,
  }));
</script>

{#if discography.artist}
  <SagaBlock
    title={discography.artist.name}
    kicker={m.music_discography_title()}
    doneLabel={m.music_discography_done()}
    heading={m.music_discography_title()}
    progress={({ seen, total }) =>
      (seen > 1
        ? m.music_discography_progress_many
        : m.music_discography_progress_one)({ seen, total })}
    square
    members={albums.map(musicDiscographyMember)}
    currentId={sourceId}
    currentSeen={entryStatus === "LISTENED"}
    adding={addMut.loading}
    onAdd={(view) => addMut.mutate(view.id)}
    addButton={m.music_status_to_listen()}
    addLabel={(title) => m.music_discography_add_label({ title })}>
    {#snippet action()}
      {#if artistHref}
        <a
          href={artistHref}
          class="link-accent"
          title={m.music_discography_all()}>
          {m.common_view_all()}
        </a>
      {/if}
    {/snippet}
    {#snippet footer()}
      {#if artistHref}
        <a href={artistHref} class="link-accent self-start text-sm">
          {m.music_discography_all()} →
        </a>
      {/if}
    {/snippet}
  </SagaBlock>
{/if}
