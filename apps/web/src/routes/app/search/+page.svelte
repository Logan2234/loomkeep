<script lang="ts">
  import { parseWorkPath } from "@loomkeep/shared/rules";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
  import {
    readRecentSearches,
    rememberCreator,
    rememberSearch,
    type RecentSearch,
  } from "#lib/search/recent-searches.js";
  import CreatorResults from "#lib/search/CreatorResults.svelte";
  import CreatorRow from "#lib/search/CreatorRow.svelte";
  import { createBarcodeScan } from "#lib/search/barcode-scan.svelte.js";
  import RecentSearches from "#lib/search/RecentSearches.svelte";
  import SearchBar from "#lib/search/SearchBar.svelte";
  import SearchHeader, {
    type SearchTab,
  } from "#lib/search/SearchHeader.svelte";
  import { searchExamples } from "#lib/search/search-examples.js";
  import SearchTools from "#lib/search/SearchTools.svelte";
  import UnifiedResults from "#lib/search/UnifiedResults.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    creatorHitHref,
    parseCreatorQuery,
    rowCreators,
  } from "#lib/search/creator-search.js";
  import { createCreatorSearch } from "#lib/search/creator-search.svelte.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { enumParam } from "#lib/shell/url-params.js";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { keys } from "#lib/api/keys.js";
  import { resolveLink } from "#lib/api/links.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import BookSearchPanel from "#lib/search/BookSearchPanel.svelte";
  import GameSearchPanel from "#lib/search/GameSearchPanel.svelte";
  import MediaSearchPanel from "#lib/search/MediaSearchPanel.svelte";
  import MusicSearchPanel from "#lib/search/MusicSearchPanel.svelte";
  import PodcastSearchPanel from "#lib/search/PodcastSearchPanel.svelte";
  import UnifiedSearchPanel from "#lib/search/UnifiedSearchPanel.svelte";
  import DiscoverShelves from "#lib/search/discover/DiscoverShelves.svelte";
  import QuickAddPanel from "#lib/library/QuickAddPanel.svelte";
  import SearchSelectionBar from "#lib/search/SearchSelectionBar.svelte";
  import ScanIsbnModal from "#lib/books/ScanIsbnModal.svelte";
  import { DOMAINS, DOMAIN_IDS } from "#lib/constants/domains.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isDiscBarcode } from "#lib/share/scan-codes.js";
  import {
    SearchSelection,
    setSearchSelection,
  } from "#lib/search/search-selection.svelte.js";
  import { isPastedLink } from "#lib/share/share-link.js";
  import { Domain, type MediaType } from "@loomkeep/shared/enums";
  import { tick, untrack } from "svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import MemberSearchPanel from "#lib/social/MemberSearchPanel.svelte";
  import MembersShelf from "#lib/social/MembersShelf.svelte";

  // The "Tout" tab: every domain at once, by shelves (UnifiedSearchPanel).
  const ALL = "ALL";
  // Other members (SOC-01), last, while social features are on.
  const MEMBERS = "MEMBERS";
  type Tab = Domain | typeof ALL | typeof MEMBERS;

  // Only the domains the user keeps enabled are searchable (mirrors the nav;
  // the API enforces the same gate on the search endpoints), in the order
  // they gave them in their settings.
  const enabledTabs = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter(isDomainEnabled)
      .map((d) => [d, DOMAINS[d]] as const),
  );
  const hasAllTab = $derived(enabledTabs.length > 1);
  const hasMembersTab = $derived(appConfig.socialEnabled);
  const showTabs = $derived(hasAllTab || hasMembersTab);

  // `type` preselects the domain tab (e.g. linked from a library page's
  // "Chercher un jeu" / empty-search-preview "Voir plus"), same idea as
  // `query` prefilling the search box. Without one, every domain at once.
  function linkedTab(params: Pick<URLSearchParams, "get">): Tab | null {
    if (params.get("type") === MEMBERS) return MEMBERS;
    return enumParam(params, "type", DOMAIN_IDS, null);
  }
  const initialDomain = linkedTab(page.url.searchParams) ?? ALL;

  let query = $state(page.url.searchParams.get("query") ?? "");
  let domain = $state<Tab>(initialDomain);

  const placeholder = $derived(
    domain === ALL
      ? m.search_placeholder_all()
      : domain === MEMBERS
        ? m.members_placeholder()
        : m.search_placeholder({ domain: DOMAINS[domain].searchHint }),
  );

  const pastedLink = $derived(isPastedLink(query) ? query.trim() : null);

  // A pasted link to a work gets the same quick-add panel as a share (UX-09):
  // iOS and desktop browsers have no share sheet to reach it through.
  const linkQuery = createApiQuery(() => ({
    key: keys.links.resolve(pastedLink ?? ""),
    fetch: () => resolveLink(pastedLink!),
    enabled: pastedLink !== null,
  }));
  const pastedHref = $derived(
    pastedLink ? (linkQuery.data?.match?.href ?? null) : null,
  );
  const pastedWork = $derived(
    pastedHref !== null && parseWorkPath(pastedHref) !== null,
  );

  // Planned domains show a "coming soon" placeholder instead of a search panel.
  const comingSoon = $derived(
    domain !== ALL &&
      domain !== MEMBERS &&
      (DOMAINS[domain].comingSoon ?? false),
  );

  // The empty search shows what's new to watch (CAT-03): only on the tabs
  // that search films and series, and only while the video domain is on,
  // for the instance and for the user.
  const showDiscover = $derived(
    !query.trim() &&
      (domain === ALL || domain === Domain.MEDIA) &&
      isDomainEnabled(Domain.MEDIA),
  );

  // If the active domain gets disabled (or was never enabled), fall back to the
  // first enabled one so the panel below always matches a visible tab — and
  // with a single domain, "Tout" would only repeat it.
  $effect(() => {
    const stale =
      domain === ALL
        ? !hasAllTab
        : domain === MEMBERS
          ? !hasMembersTab
          : !isDomainEnabled(domain);
    if (stale && enabledTabs.length > 0) {
      domain = enabledTabs[0][0];
    }
  });

  // Mirror query + domain into the URL (via `goto`, replacing the current
  // history entry — see LibraryBrowser's `syncUrl` for why `replaceState`
  // from $app/navigation doesn't work for this) so navigating back here from
  // a result's detail page restores this search instead of resetting it.
  const debouncedSyncUrl = debounce(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    if (domain !== ALL) params.set("type", domain);
    const qs = params.toString();
    void goto(qs ? `?${qs}` : page.url.pathname, {
      replace: true,
      reset: false,
    });
  }, SEARCH_DEBOUNCE_MS);
  $effect(() => {
    void query;
    void domain;
    debouncedSyncUrl.call();
    // Once the page is left, a pending mirror would rewrite the next page's address.
    return debouncedSyncUrl.cancel;
  });

  // Long press on a result (PRV-09). Other results mean another selection:
  // one made for the previous search would act on works no longer shown.
  const selection = new SearchSelection();
  setSearchSelection(selection);
  $effect(() => {
    void query;
    void domain;
    untrack(() => selection.exit());
  });

  let recent = $state<RecentSearch[]>(readRecentSearches());
  const reducedMotion = prefersReducedMotion();

  // Results come as you type, so a term counts once it's been acted on, not
  // at each letter: Enter, or opening one of its results.
  function rememberOnOpen(event: MouseEvent) {
    if (selection.active) return;
    const link = (event.target as Element).closest("a");
    // A person, a studio or a franchise is remembered itself (openCreator), not
    // the letters that found it.
    if (link && !/^\/app\/(people|studios|franchises)\//.test(link.pathname))
      rememberSearch(query);
  }

  // Tab cycles the domain instead of leaving the field — the tabs above the
  // bar are the fast path at a glance, this is the fast path without leaving
  // the keyboard. Escape blurs back out to normal Tab navigation.
  function handleSearchKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") recent = rememberSearch(query);
    if (event.key === "Escape") {
      (event.currentTarget as HTMLInputElement).blur();
      return;
    }
    if (event.key === "Tab" && showTabs) {
      event.preventDefault();
      const ids: Tab[] = [
        ...(hasAllTab ? [ALL as Tab] : []),
        ...enabledTabs.map(([d]) => d),
        ...(hasMembersTab ? [MEMBERS as Tab] : []),
      ];
      const i = ids.indexOf(domain);
      domain = ids[(i + (event.shiftKey ? -1 : 1) + ids.length) % ids.length];
    }
  }

  let mediaType = $state<MediaType | undefined>(undefined);
  let bookMode = $state<"title" | "isbn">("title");

  // People, studios and franchises (CRE-09): one answer for every tab, each
  // keeping its own domain's. "@name" searches only people, without works.
  const peopleMode = $derived(parseCreatorQuery(query).people);
  const creators = createCreatorSearch(
    () => query,
    () =>
      !pastedLink &&
      !comingSoon &&
      domain !== MEMBERS &&
      !(domain === Domain.BOOKS && bookMode === "isbn"),
  );

  // How many works the panel found for the query as typed now; null until it
  // answers. The creators row waits for it, so the two land together and a
  // query with no work can offer the creators that match less well.
  const typed = $derived(query.trim());
  let worksSettled = $state<number | null>(null);
  $effect(() => {
    void typed;
    void domain;
    void mediaType;
    void bookMode;
    untrack(() => (worksSettled = null));
  });

  const creatorRow = $derived.by(() => {
    const hits = creators.hits;
    if (!hits || worksSettled === null || domain === MEMBERS) return null;
    const strong = rowCreators(hits, domain, true);
    if (strong.length > 0) {
      return { title: m.search_creators_title(), hits: strong };
    }
    const near = worksSettled === 0 ? rowCreators(hits, domain, false) : [];
    return near.length > 0
      ? { title: m.search_creators_near(), hits: near }
      : null;
  });
  const people = $derived(
    creators.hits && domain !== MEMBERS
      ? rowCreators(creators.hits, domain, false, Number.POSITIVE_INFINITY)
      : undefined,
  );

  const v2 = isUiV2();
  const headerTabs = $derived<(SearchTab & { isNew?: boolean })[]>([
    ...(hasAllTab
      ? [
          {
            value: ALL,
            label: m.search_tab_all(),
            icon: "search" as const,
            color: "var(--btn)",
            examples: enabledTabs.flatMap(([d]) =>
              searchExamples(d).slice(0, 1),
            ),
          },
        ]
      : []),
    ...enabledTabs.map(([value, tab]) => ({
      value,
      label: tab.label,
      icon: tab.icon,
      color: tab.accent,
      examples: searchExamples(value),
      soon: tab.comingSoon,
    })),
    ...(hasMembersTab
      ? [
          {
            value: MEMBERS,
            label: m.members_title(),
            icon: "users" as const,
            color: "var(--btn)",
            examples: [],
            isNew: isFeatureNew("member-search"),
          },
        ]
      : []),
  ]);
  let bestCover = $state<string | null>(null);
  const searching = $derived(
    typed.length >= 2 &&
      worksSettled === null &&
      domain !== MEMBERS &&
      !comingSoon &&
      !pastedLink &&
      !peopleMode,
  );
  function openCreator(hit: CreatorSearchHitDto) {
    recent = rememberCreator({
      href: creatorHitHref(hit),
      name: hit.name,
      kind: hit.kind,
      imageUrl: hit.imageUrl,
      source: hit.source,
    });
  }

  function typeIsbn() {
    scan.close();
    bookMode = "isbn";
    void tick().then(() =>
      document.querySelector<HTMLInputElement>("main [type=search]")?.focus(),
    );
  }

  function onIsbnScanned(isbn: string) {
    bookMode = "isbn";
    query = isbn;
  }

  const scan = createBarcodeScan({
    kind: () =>
      domain === Domain.BOOKS
        ? "isbn"
        : domain === Domain.MUSIC
          ? "disc"
          : null,
    onIsbn: onIsbnScanned,
  });

  // A new link while the page is open (the Android widget's categories): the
  // page stays mounted, so `initialDomain` alone wouldn't see it.
  $effect(() => {
    const linked = linkedTab(page.url.searchParams);
    if (linked) untrack(() => (domain = linked));
  });

  // The Android widget's scanner button (`?scan`). Mirroring the search into
  // the URL drops the parameter, so each tap on the widget scans once.
  $effect(() => {
    if (!page.url.searchParams.has("scan") || !scan.supported) return;
    untrack(() => {
      // The widget opens on books, unless it links the music tab.
      if (domain !== Domain.MUSIC) domain = "BOOKS";
      debouncedSyncUrl.call();
      scan.start(domain === Domain.MUSIC ? "disc" : "isbn");
    });
  });
</script>

<svelte:head>
  <title>{m.common_search()} · {m.common_loomkeep()}</title>
</svelte:head>

<div class="mx-auto max-w-6xl px-5 py-6 md:px-8 {v2 ? 'md:py-8' : 'md:py-10'}">
  {#if v2}
    <SearchHeader
      bind:query
      {placeholder}
      tabs={headerTabs}
      current={domain}
      busy={searching}
      lightUrl={typed && domain === ALL && !searching ? bestCover : null}
      onSelect={(tab) => (domain = tab as Tab)}
      onkeydown={handleSearchKeydown}
      scan={scan.button} />
  {:else}
    <PageHeader
      back="/app"
      backInHistory
      backOnPhoneOnly
      icon="search"
      title={m.common_search()}
      class="mb-6" />

    <SearchBar
      bind:query
      {placeholder}
      tabs={showTabs ? headerTabs : []}
      current={domain}
      accent={domain === ALL || domain === MEMBERS
        ? "var(--accent)"
        : DOMAINS[domain].accent}
      bind:mediaType
      bind:bookMode
      onSelect={(tab) => (domain = tab as Tab)}
      onkeydown={handleSearchKeydown}
      scan={scan.button} />
  {/if}

  {#if domain === MEMBERS}
    <MemberSearchPanel {query} />
  {:else if !query.trim() && !comingSoon && (recent.length > 0 || showDiscover)}
    {#if recent.length > 0}
      <RecentSearches
        bind:recent
        onpick={(term) => (query = term)}
        class={showDiscover ? "mb-8" : ""} />
    {/if}
    {#if showDiscover}
      <DiscoverShelves />
    {/if}
  {:else if pastedLink && pastedWork}
    {#key pastedHref}
      <div class="max-w-xl">
        <QuickAddPanel href={pastedHref!} link={pastedLink} />
      </div>
    {/key}
  {:else if pastedLink && linkQuery.loading}
    <div class="card h-40 max-w-xl animate-pulse" aria-busy="true"></div>
  {:else if pastedLink}
    <section class="card p-5">
      <h2 class="font-display text-lg font-bold">{m.search_link_title()}</h2>
      <p class="text-dim mt-1 text-sm">{m.search_link_body()}</p>
      <a
        class="btn btn-primary mt-4"
        href={`/app/share?url=${encodeURIComponent(pastedLink)}`}>
        {m.search_link_open()}
      </a>
    </section>
  {:else if comingSoon}
    <EmptyState padding="py-14" class="flex flex-col items-center gap-2">
      <Icon name="boardgame" class="text-dim/60 h-8 w-8" />
      <p class="text-fg font-semibold">{m.common_coming_soon()}</p>
      <p class="max-w-xs text-sm">
        {m.search_coming_soon_desc()}
      </p>
    </EmptyState>
  {:else if peopleMode}
    {#if people && people.length > 0 && v2}
      <CreatorResults
        hits={people}
        title={m.search_creators_people()}
        onopen={openCreator} />
    {:else if people && people.length > 0}
      <CreatorRow
        hits={people}
        title={m.search_creators_people()}
        onopen={openCreator} />
    {:else if people}
      <EmptyState art="search" title={m.search_creators_people_empty()} />
    {:else if creators.loading}
      <div class="grid gap-1.5 md:grid-cols-3" aria-busy="true">
        <div class="skeleton h-16 rounded-xl"></div>
        <div class="skeleton h-16 rounded-xl"></div>
        <div class="skeleton h-16 rounded-xl"></div>
      </div>
    {/if}
    {#if domain === ALL && hasMembersTab}
      <MembersShelf {query} onshowall={() => (domain = MEMBERS)} />
    {/if}
  {:else}
    {#if creatorRow && !v2}
      <CreatorRow
        hits={creatorRow.hits}
        title={creatorRow.title}
        onopen={openCreator} />
    {:else if creatorRow && domain !== ALL}
      <div class="mb-9" in:fade={{ duration: reducedMotion ? 0 : 180 }}>
        <CreatorResults
          hits={creatorRow.hits}
          title={creatorRow.title}
          onopen={openCreator} />
      </div>
    {/if}
    {#if v2 && domain !== ALL}
      <SearchTools
        {domain}
        bind:mediaType
        bind:bookMode
        count={worksSettled}
        {selection} />
    {/if}
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div onclick={rememberOnOpen}>
      {#if domain === ALL && v2}
        <UnifiedResults
          {query}
          order={enabledTabs.map(([d]) => d)}
          creators={creatorRow}
          creatorsReady={creators.hits !== undefined || !creators.loading}
          onseeall={(d) => (domain = d)}
          onSettled={(count) => (worksSettled = count)}
          onBest={(cover) => (bestCover = cover)}
          onopencreator={openCreator} />
      {:else if domain === ALL}
        <UnifiedSearchPanel
          {query}
          order={enabledTabs.map(([d]) => d)}
          onseeall={(d) => (domain = d)}
          onSettled={(count) => (worksSettled = count)} />
      {:else if domain === Domain.MEDIA}
        <MediaSearchPanel
          {query}
          type={mediaType}
          onSettled={(count) => (worksSettled = count)} />
      {:else if domain === Domain.GAMES}
        <GameSearchPanel
          {query}
          onSettled={(count) => (worksSettled = count)} />
      {:else if domain === Domain.BOOKS}
        <BookSearchPanel
          {query}
          mode={bookMode}
          onSettled={(count) => (worksSettled = count)} />
      {:else if domain === Domain.MUSIC}
        <MusicSearchPanel
          {query}
          onSettled={(count) => (worksSettled = count)} />
      {:else if domain === Domain.PODCASTS}
        <PodcastSearchPanel
          {query}
          onSettled={(count) => (worksSettled = count)} />
      {/if}
      {#if domain === ALL && hasMembersTab}
        <MembersShelf {query} onshowall={() => (domain = MEMBERS)} />
      {/if}
    </div>
  {/if}
</div>

<svelte:window
  onkeydown={(event) => {
    if (event.key !== "Escape" || !selection.active) return;
    // The bar's List menu closes on the same Escape, from a listener that
    // runs after this one: only once the event is over does it say so.
    setTimeout(() => {
      if (!event.defaultPrevented) selection.exit();
    });
  }} />

{#if selection.active}
  <SearchSelectionBar {selection} />
{/if}

{#if scan.open === "disc"}
  <ScanIsbnModal
    onclose={scan.close}
    ondetect={scan.onDisc}
    accept={isDiscBarcode}
    formats={["ean_13", "upc_a", "ean_8"]}
    title={m.scan_disc_title()}
    hint={m.scan_disc_hint()} />
{:else if scan.open}
  <ScanIsbnModal
    onclose={scan.close}
    ondetect={onIsbnScanned}
    onmanual={typeIsbn} />
{/if}
