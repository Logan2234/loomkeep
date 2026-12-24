<script lang="ts">
  import { updateMe } from "#lib/api/auth.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { legalDocumentUrls } from "#lib/shell/legal-documents.js";
  import {
    CHANGELOG_URL,
    DOCS_URL,
    FEEDBACK_BUG_REPORTS_URL,
    FEEDBACK_URL,
    GITHUB_REPO_URL,
    ROADMAP_URL,
  } from "#lib/constants/external-links.js";
  import { m } from "#lib/paraglide/messages.js";
  import { languageOptions } from "#lib/shell/locales.js";
  import { getLocale, setLocale } from "#lib/paraglide/runtime.js";
  import {
    PROVIDER_BRANDS,
    type ProviderBrandKey,
  } from "#lib/work/provider-brands.js";
  import type { Locale } from "@loomkeep/shared/catalog";
  import Wordmark from "#lib/ui/Wordmark.svelte";

  // The catalogues whose artwork the landing page shows. TMDB's API terms
  // require its notice wherever its data appears, signed out included.
  const DATA_SOURCES: ProviderBrandKey[] = [
    "tmdb",
    "igdb",
    "openlibrary",
    "musicbrainz",
  ];

  const hosted = isHostedInstance();

  // Signed in, initAuth re-applies the account's locale on every load, so the
  // choice is saved there too — or the page would switch back mid-visit.
  const saveLocaleMut = createApiMutation(() => ({
    mutate: (next: Locale) => updateMe({ locale: next }),
    onSuccess: (_data, next) => setLocale(next),
  }));

  function chooseLocale(next: Locale) {
    if (auth.isLoggedIn) saveLocaleMut.mutate(next);
    else setLocale(next);
  }

  const COLUMNS: {
    title: string;
    links: {
      label: string;
      href: string;
      external?: boolean;
      event: string;
      socialOnly?: boolean;
      /** Speaks for loomkeep.app: left off another instance's page. */
      hostedOnly?: boolean;
      /** Points at the operator's own text on a self-host, if it has one. */
      document?: "terms" | "privacy";
    }[];
  }[] = [
    {
      title: m.landing_footer_col_product(),
      links: [
        {
          label: m.common_register(),
          href: "/register",
          event: "footer-register",
        },
        { label: m.common_login(), href: "/login", event: "footer-login" },
        {
          label: m.landing_footer_link_roadmap(),
          href: ROADMAP_URL,
          external: true,
          event: "footer-roadmap",
          hostedOnly: true,
        },
        {
          label: m.landing_footer_changelog(),
          href: CHANGELOG_URL,
          external: true,
          event: "footer-changelog",
          hostedOnly: true,
        },
        {
          label: m.landing_footer_link_docs(),
          href: DOCS_URL,
          external: true,
          event: "footer-docs",
        },
        {
          label: m.landing_footer_link_api(),
          href: `${DOCS_URL}/api/`,
          external: true,
          event: "footer-api",
        },
      ],
    },
    {
      title: m.landing_footer_col_contribute(),
      links: [
        {
          label: m.landing_footer_link_source(),
          href: GITHUB_REPO_URL,
          external: true,
          event: "footer-github",
        },
        {
          label: m.common_suggest_idea(),
          href: FEEDBACK_URL,
          external: true,
          event: "footer-feedback",
          hostedOnly: true,
        },
        {
          label: m.common_report_bug(),
          href: FEEDBACK_BUG_REPORTS_URL,
          external: true,
          event: "footer-bug-report",
          hostedOnly: true,
        },
        {
          label: m.landing_footer_link_selfhost(),
          href: `${DOCS_URL}/self-hosting/`,
          external: true,
          event: "footer-selfhost",
          hostedOnly: true,
        },
        {
          // The README's Support section lists every donation platform; the
          // in-app page that does the same is behind sign-in.
          label: m.landing_footer_link_support(),
          href: `${GITHUB_REPO_URL}#support`,
          external: true,
          event: "footer-support",
          hostedOnly: true,
        },
      ],
    },
    {
      title: m.landing_footer_col_legal(),
      links: [
        {
          label: m.common_legal_notice(),
          href: "/legal/legal-notice",
          event: "footer-legal-notice",
          hostedOnly: true,
        },
        {
          label: m.common_privacy(),
          href: "/legal/privacy-policy",
          event: "footer-privacy",
          document: "privacy",
        },
        {
          label: m.common_terms(),
          href: "/legal/terms-of-service",
          event: "footer-terms",
          document: "terms",
        },
        {
          label: m.accessibility_page_title(),
          href: "/legal/accessibility",
          event: "footer-accessibility",
          hostedOnly: true,
        },
        {
          label: m.common_transparency(),
          href: "/legal/transparency",
          event: "footer-transparency",
          hostedOnly: true,
          socialOnly: true,
        },
      ],
    },
  ];

  const columns = $derived(
    COLUMNS.map((column) => ({
      title: column.title,
      links: column.links
        .filter(
          (link) =>
            (!link.hostedOnly || hosted) &&
            (!link.socialOnly || appConfig.socialEnabled),
        )
        .map((link) =>
          link.document && !hosted
            ? {
                ...link,
                href: legalDocumentUrls()[link.document],
                external: true,
              }
            : link,
        )
        .filter((link) => link.href),
    })).filter((column) => column.links.length > 0),
  );
</script>

<footer class="border-border border-t">
  <div class="v2:max-w-6xl v2:md:px-5 mx-auto max-w-5xl px-5 pt-12 md:px-8">
    <div
      class="grid gap-10 {hosted
        ? 'md:grid-cols-[1.4fr_repeat(3,1fr)]'
        : 'md:grid-cols-[1.4fr_repeat(2,1fr)]'}">
      <div>
        <span class="font-display text-xl font-extrabold tracking-tight">
          <Wordmark />
        </span>
        <p class="text-dim mt-3 max-w-xs text-sm">
          {m.landing_footer_tagline()}
        </p>
        <ul class="text-dim mt-5 flex flex-col gap-1.5 text-xs">
          <li class="flex items-center gap-2">
            <Icon name="shield" class="h-3.5 w-3.5 shrink-0" />
            {m.landing_footer_license()}
          </li>
          <li class="flex items-center gap-2">
            <Icon name="download" class="h-3.5 w-3.5 shrink-0" />
            {m.landing_footer_export()}
          </li>
        </ul>
      </div>

      {#each columns as column (column.title)}
        <nav aria-label={column.title}>
          <p
            class="timecode v2:text-fg v2:text-sm v2:font-bold v2:tracking-normal v2:normal-case text-micro tracking-[0.18em] uppercase">
            {column.title}
          </p>
          <ul class="mt-4 flex flex-col gap-2.5">
            {#each column.links as link (link.label)}
              <li>
                <a
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noopener noreferrer" : undefined}
                  data-umami-event={link.event}
                  class="text-dim hover:text-fg text-sm transition-colors">
                  {link.label}
                </a>
              </li>
            {/each}
          </ul>
        </nav>
      {/each}
    </div>

    <div class="text-dim mt-10 grid gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p id="footer-data-sources">{m.landing_footer_data_sources()}</p>
        <ul
          aria-labelledby="footer-data-sources"
          class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {#each DATA_SOURCES as source (source)}
            <li>
              <a
                href={PROVIDER_BRANDS[source].url}
                target="_blank"
                rel="noopener noreferrer"
                data-umami-event={`footer-data-source-${source}`}
                class="hover:text-fg inline-flex items-center gap-1.5 transition-colors">
                <ProviderMark
                  brand={source}
                  decorative
                  class="h-3.5 w-3.5 shrink-0" />
                {PROVIDER_BRANDS[source].name}
              </a>
            </li>
          {/each}
        </ul>
      </div>
      <p>{m.datasource_tmdb_notice()}</p>
    </div>

    <div
      class="border-border text-dim mt-6 flex flex-wrap items-center gap-4 border-t py-3 text-xs {hosted
        ? 'justify-between'
        : 'justify-end'}">
      {#if hosted}<p>{m.landing_footer_signature()}</p>{/if}
      <Combobox
        label={m.common_language()}
        options={languageOptions()}
        values={[getLocale()]}
        onChange={([next]) => chooseLocale(next as Locale)} />
    </div>
  </div>
</footer>
