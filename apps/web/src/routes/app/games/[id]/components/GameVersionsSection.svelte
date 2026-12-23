<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  // The games tied to this one (CRE-10): its original, remakes, remasters,
  // standalone expansions. Each has its own page, which links back here.
  import type { GameVersionDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Poster from "#lib/work/Poster.svelte";
  import { versionKindLabel } from "#lib/games/game-kinds.js";

  let { versions }: { versions: GameVersionDto[] } = $props();

  const v2 = isUiV2();
</script>

{#if versions.length > 0}
  <section class="v2:mt-0 mt-10">
    <h2 class="font-display mb-3 text-xl font-bold">
      {m.game_versions_title()}
    </h2>
    <ul
      class="v2:grid-cols-[repeat(auto-fill,8rem)] v2:gap-4 grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-3">
      {#each versions as version (version.sourceId)}
        <li class="min-w-0">
          <a
            href={workPath({ domain: "GAMES", sourceId: version.sourceId })}
            class="group isolate block">
            {#if v2}
              <CoverFrame src={version.coverUrl}>
                <Poster
                  src={version.coverUrl}
                  title={version.title}
                  alt=""
                  adult={version.isAdult} />
              </CoverFrame>
            {:else}
              <div
                class="card group-hover:border-accent transition-colors duration-150">
                <Poster
                  src={version.coverUrl}
                  title={version.title}
                  alt=""
                  adult={version.isAdult} />
              </div>
            {/if}
            <p class="v2:mt-2 v2:text-sm mt-1.5 truncate text-xs font-semibold">
              {version.title}
            </p>
            <p class="text-dim text-micro v2:text-sm">
              {versionKindLabel(
                version.kind,
              )}{#if version.year}&nbsp;·&nbsp;<span class="timecode">
                  {version.year}
                </span>{/if}
            </p>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
