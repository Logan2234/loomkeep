<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  // The games tied to this one (CRE-10): its original, remakes, remasters,
  // standalone expansions. Each has its own page, which links back here.
  import type { GameVersionDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { versionKindLabel } from "#lib/games/game-kinds.js";

  let { versions }: { versions: GameVersionDto[] } = $props();
</script>

{#if versions.length > 0}
  <section class="mt-0">
    <h2 class="font-display mb-3 text-xl font-bold">
      {m.game_versions_title()}
    </h2>
    <ul class="grid grid-cols-[repeat(auto-fill,8rem)] gap-4">
      {#each versions as version (version.sourceId)}
        <li class="min-w-0">
          <a
            href={workPath({ domain: "GAMES", sourceId: version.sourceId })}
            class="group isolate block">
            <CoverFrame src={version.coverUrl}>
              <Poster
                src={version.coverUrl}
                title={version.title}
                alt=""
                adult={version.isAdult} />
            </CoverFrame>

            <p class="mt-2 truncate text-sm font-semibold">
              {version.title}
            </p>
            <p class="text-dim text-sm">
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
