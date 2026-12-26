<script lang="ts">
  import { page } from "$app/state";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import {
    IGDB_API,
    MUSICBRAINZ_API,
    OMDB_API,
    OPENLIBRARY_API,
    PODCAST_INDEX,
    TMDB_API,
  } from "#lib/constants/external-links.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { ProviderBrandKey } from "#lib/work/provider-brands.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { WORK_DOMAINS } from "@loomkeep/shared/catalog";
  import { Domain } from "@loomkeep/shared/enums";
  import BlockRow from "../components/BlockRow.svelte";
  import SettingsSection from "../components/SettingsSection.svelte";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";

  // TMDB's notice text is quoted verbatim by their API Terms of Use and kept
  // identical across locales for that reason — see messages/*.json.
  const PROVIDERS: {
    brand?: ProviderBrandKey;
    name: string;
    href: string;
    notice: string;
    domain: Domain;
    /** What it brings, for the new interface. */
    brings: string;
    license?: string;
  }[] = [
    {
      brand: "tmdb",
      name: "TMDB",
      href: TMDB_API,
      notice: m.datasource_tmdb_notice(),
      domain: Domain.MEDIA,
      brings: m.settings_datasources_tmdb_brings(),
    },
    {
      brand: "omdb",
      name: "OMDb",
      href: OMDB_API,
      notice: m.settings_datasources_omdb_notice(),
      domain: Domain.MEDIA,
      brings: m.settings_datasources_omdb_brings(),
      license: "CC BY-NC 4.0",
    },
    {
      brand: "igdb",
      name: "IGDB",
      href: IGDB_API,
      notice: m.settings_datasources_igdb_notice(),
      domain: Domain.GAMES,
      brings: m.settings_datasources_igdb_brings(),
    },
    {
      brand: "openlibrary",
      name: "Open Library",
      href: OPENLIBRARY_API,
      notice: m.settings_datasources_openlibrary_notice(),
      domain: Domain.BOOKS,
      brings: m.settings_datasources_openlibrary_brings(),
      license: "CC0",
    },
    {
      brand: "musicbrainz",
      name: "MusicBrainz",
      href: MUSICBRAINZ_API,
      notice: m.settings_datasources_musicbrainz_notice(),
      domain: Domain.MUSIC,
      brings: m.settings_datasources_musicbrainz_brings(),
      license: "CC0, CC BY-NC-SA 3.0",
    },
    {
      brand: "coverartarchive",
      name: "Cover Art Archive",
      href: "https://coverartarchive.org/",
      notice: m.settings_datasources_coverart_notice(),
      domain: Domain.MUSIC,
      brings: m.settings_datasources_coverart_brings(),
    },
    {
      name: "Podcast Index",
      href: PODCAST_INDEX,
      notice: m.settings_datasources_podcastindex_notice(),
      domain: Domain.PODCASTS,
      brings: m.settings_datasources_podcastindex_brings(),
    },
    {
      brand: "justwatch",
      name: "JustWatch",
      href: "https://www.justwatch.com/",
      notice: m.settings_datasources_justwatch_notice(),
      domain: Domain.MEDIA,
      brings: m.settings_datasources_justwatch_brings(),
    },
  ];

  const anchorOf = (name: string) =>
    `datasource-${name.toLowerCase().replaceAll(" ", "-")}`;
</script>

<SettingsSection slug="data-sources">
  {#if isUiV2()}
    {#each WORK_DOMAINS as domain, index (domain)}
      <section class={index > 0 ? "mt-8" : ""}>
        <h2
          class="font-display mb-3 flex items-center gap-2.5 text-xl font-bold">
          <span class="flex" style:color={DOMAINS[domain].accent}>
            <Icon name={DOMAINS[domain].icon} class="h-5.5 w-5.5" />
          </span>
          {DOMAINS[domain].label}
        </h2>
        <div class="bg-surface rounded-2xl p-1">
          {#each PROVIDERS.filter((p) => p.domain === domain) as p (p.name)}
            <BlockRow
              anchor={anchorOf(p.name)}
              title={p.name}
              detail={p.brings}
              note={p.brand === "tmdb" ? p.notice : undefined}
              href={p.href}>
              {#snippet mark()}
                {#if p.brand}
                  <ProviderMark
                    brand={p.brand}
                    decorative
                    class="h-6.5 w-6.5 text-[0.8rem]" />
                {:else}
                  <Icon name="podcast" class="text-soft h-6 w-6" />
                {/if}
              {/snippet}
              {#snippet aside()}
                {#if p.license}
                  <span
                    class="text-dim shrink-0 text-right text-sm max-sm:max-w-20">
                    {p.license}
                  </span>
                {/if}
              {/snippet}
            </BlockRow>
          {/each}
        </div>
      </section>
    {/each}
  {:else}
    <ul class="grid auto-rows-fr grid-cols-1 gap-2 sm:grid-cols-2">
      {#each PROVIDERS as p (p.name)}
        <li class="flex">
          <a
            id={anchorOf(p.name)}
            use:flashAnchor={{
              anchor: anchorOf(p.name),
              hash: page.url.hash,
            }}
            href={p.href}
            target="_blank"
            rel="noopener noreferrer"
            class="inset-card hover:border-accent hover:bg-surface-2 flex h-full w-full items-start gap-2.5 p-4 text-left text-sm transition-[border-color,background-color]">
            {#if p.brand}
              <ProviderMark
                brand={p.brand}
                decorative
                class="mt-0.5 h-4 w-4 shrink-0" />
            {/if}
            <span class="min-w-0">
              <span class="font-semibold">{p.name}</span>
              <span class="text-dim mt-1 block text-xs font-normal">
                {p.notice}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</SettingsSection>
