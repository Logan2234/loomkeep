<script lang="ts">
  // The games tied to this one (CRE-10): its original, remakes, remasters,
  // standalone expansions. Each has its own page, which links back here.
  import type { GameVersionDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import Poster from "#lib/work/Poster.svelte";
  import type { GameVersionKind } from "@loomkeep/shared/contracts";

  let { versions }: { versions: GameVersionDto[] } = $props();

  const KIND_LABEL: Record<GameVersionKind, () => string> = {
    ORIGINAL: () => m.game_version_kind_original(),
    REMAKE: () => m.game_version_kind_remake(),
    REMASTER: () => m.game_version_kind_remaster(),
    EXPANDED: () => m.game_version_kind_expanded(),
    STANDALONE_EXPANSION: () => m.game_version_kind_standalone(),
    FORK: () => m.game_version_kind_fork(),
  };
</script>

{#if versions.length > 0}
  <section class="mt-10">
    <h2 class="font-display mb-3 text-xl font-bold">
      {m.game_versions_title()}
    </h2>
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-3">
      {#each versions as version (version.sourceId)}
        <li class="min-w-0">
          <a href="/app/games/{version.sourceId}" class="group block">
            <div
              class="card group-hover:border-accent transition-colors duration-150">
              <Poster
                src={version.coverUrl}
                title={version.title}
                alt=""
                adult={version.isAdult} />
            </div>
            <p class="mt-1.5 truncate text-xs font-semibold">
              {version.title}
            </p>
            <p class="text-dim text-micro">
              {KIND_LABEL[version.kind]()}{#if version.year}&nbsp;·&nbsp;<span
                  class="timecode">
                  {version.year}
                </span>{/if}
            </p>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
