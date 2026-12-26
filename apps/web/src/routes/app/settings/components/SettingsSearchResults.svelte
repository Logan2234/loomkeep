<script lang="ts">
  import SettingsLinkRow from "./SettingsLinkRow.svelte";

  import { m } from "#lib/paraglide/messages.js";
  import { SETTINGS_SEARCHABLE, sectionHref } from "../nav";
  import { groupSearchHits, hitHref, searchSettings } from "../search";
  import { settingsSearch } from "../search-state.svelte";
  import { isSectionVisible } from "../section-visibility";

  const visibleSections = $derived(
    SETTINGS_SEARCHABLE.filter(isSectionVisible),
  );
  const results = $derived(
    searchSettings(settingsSearch.query, visibleSections),
  );
  const resultGroups = $derived(groupSearchHits(results));
  const query = $derived(settingsSearch.query.trim());
</script>

<!-- The section underneath is still mounted-in-name-only while a query is
     active, so without this the tab keeps its title. -->
<svelte:head>
  <title>{m.common_results()} · {m.common_loomkeep()}</title>
</svelte:head>

<h1 class="font-display mb-1 text-2xl font-bold tracking-tight">
  {m.common_results()}
</h1>

{#if results.length === 0}
  <p class="text-dim mt-4 text-sm">{m.settings_search_empty({ query })}</p>
{:else}
  <p class="text-dim mb-6 text-sm">
    {results.length > 1
      ? m.settings_search_count_many({ count: results.length, query })
      : m.settings_search_count_one({ count: results.length, query })}
  </p>
  <div class="v2:space-y-5 space-y-3">
    {#each resultGroups as group (group.section.slug)}
      <ul class="setting-list">
        <li>
          <SettingsLinkRow
            icon={group.section.icon}
            iconClass="h-5 w-5 shrink-0 {group.section.danger
              ? 'text-danger'
              : 'text-accent'}"
            href={sectionHref(group.section.slug)}
            onclick={() => settingsSearch.clear()}
            class="hover:bg-surface-2 flex items-center gap-3.5 px-4 py-3.5 transition-colors">
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">
                {group.section.label}
              </span>
              {#if group.section.description}
                <span
                  class="timecode v2:font-sans v2:text-sm block truncate text-[0.7rem]">
                  {group.section.description}
                </span>
              {/if}
            </span>
          </SettingsLinkRow>
        </li>
        {#each group.entries as hit (hit.entryId)}
          <li>
            <a
              href={hitHref(hit)}
              onclick={() => settingsSearch.clear()}
              class="setting-link hover:bg-surface-2 v2:text-soft v2:py-2.5 v2:text-[0.9375rem] text-dim hover:text-fg block py-3 pr-4 pl-12 text-sm transition-colors">
              <span class="v2:pl-13.5">{hit.entryLabel}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/each}
  </div>
{/if}
