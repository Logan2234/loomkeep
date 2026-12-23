<script lang="ts">
  import type { MusicEntryDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { shortDay } from "#lib/sessions/session-presentation.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { slide } from "svelte/transition";

  // An album's listens beside its V2 page, the latest first.
  let {
    entry,
    saving,
    onRemoveRelisten,
    onRemoveFirstListen,
  }: {
    entry: Pick<MusicEntryDto, "finishedAt" | "relistens">;
    saving: boolean;
    onRemoveRelisten: (id: string) => void;
    onRemoveFirstListen: () => void;
  } = $props();

  const SHOWN = 3;
  const reduced = prefersReducedMotion();
  const now = new Date();
  let unfolded = $state(false);

  const listens = $derived([
    ...entry.relistens
      .toSorted((a, b) => b.finishedAt.localeCompare(a.finishedAt))
      .map(({ id, finishedAt }) => ({
        id,
        at: finishedAt,
        label: m.music_relisten(),
        removeLabel: m.music_delete_relisten(),
        remove: () => onRemoveRelisten(id),
      })),
    ...(entry.finishedAt
      ? [
          {
            id: "first",
            at: entry.finishedAt,
            label: m.music_first_listen(),
            removeLabel: m.music_delete_first_listen(),
            remove: onRemoveFirstListen,
          },
        ]
      : []),
  ]);
</script>

{#snippet all()}
  {#if listens.length > SHOWN}
    <button
      type="button"
      class="link-accent"
      aria-expanded={unfolded}
      onclick={() => (unfolded = !unfolded)}>
      {unfolded ? m.common_see_less() : m.common_view_all()}
    </button>
  {/if}
{/snippet}

{#if listens.length > 0}
  <SideBlock title={m.music_your_listens()} action={all}>
    <ol>
      {#each unfolded ? listens : listens.slice(0, SHOWN) as listen (listen.id)}
        <li
          class="grid min-h-10 grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-x-3"
          transition:slide={{ duration: reduced ? 0 : 200 }}>
          <time class="text-dim" datetime={listen.at}>
            {shortDay(listen.at, now)}
          </time>
          <span class="font-semibold">{listen.label}</span>
          <button
            type="button"
            class="btn-icon text-dim hover:text-fg"
            aria-label={listen.removeLabel}
            title={listen.removeLabel}
            disabled={saving}
            onclick={listen.remove}>
            <Icon name="x" class="h-4 w-4" />
          </button>
        </li>
      {/each}
    </ol>
  </SideBlock>
{/if}
