<script lang="ts">
  // One carousel for every franchise the game belongs to: Smash Bros.
  // Ultimate sits in 27, one carousel each would bury the page.
  import type { GameFranchiseDto } from "#lib/api/generated/contracts.js";
  import { franchiseHref } from "#lib/creators/creator-href.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import { toCarouselItems } from "#lib/ui/carousel.js";
  import RelatedCarousel from "#lib/work/RelatedCarousel.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { defaultFranchise } from "./game-franchises.js";

  let {
    title,
    franchises,
    hiddenIds,
  }: {
    /** The game's title, which picks the franchise shown first. */
    title: string;
    franchises: GameFranchiseDto[];
    /** Games the page already shows in a block of their own. */
    hiddenIds: Set<string>;
  } = $props();

  const listed = $derived(
    franchises
      .map((f) => ({
        ...f,
        games: f.games.filter((g) => !hiddenIds.has(g.sourceId)),
      }))
      .filter((f) => f.games.length > 0),
  );
  let chosenId = $state<string | null>(null);
  const current = $derived(
    listed.find((f) => f.id === chosenId) ?? defaultFranchise(title, listed),
  );
</script>

{#if current}
  <RelatedCarousel
    title={m.game_franchise_title({ name: current.name })}
    items={toCarouselItems(current.games, "/app/games")}
    more={{
      href: franchiseHref(current),
      label: m.game_franchise_see_all(),
    }}>
    {#snippet heading()}
      {#if listed.length > 1}
        <!-- The menu sits beside the heading: inside, its options would be read as the heading's name. -->
        <div
          class="font-display flex flex-wrap items-baseline gap-x-1.5 text-xl font-bold">
          <h2>{m.game_franchise_in()}</h2>
          <Combobox
            inline
            label={m.game_franchise()}
            options={listed
              .map((f) => ({ label: f.name, value: f.id }))
              .sort((a, b) => a.label.localeCompare(b.label))}
            values={[current.id]}
            onChange={(v) => (chosenId = v[0] ?? chosenId)} />
        </div>
      {:else}
        <h2 class="font-display text-xl font-bold">
          {m.game_franchise_in()}
          {current.name}
        </h2>
      {/if}
    {/snippet}
  </RelatedCarousel>
{/if}
