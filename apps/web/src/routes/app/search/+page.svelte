<script lang="ts">
  import { parseWorkPath, workPath } from "@loomkeep/shared/rules";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { flip } from "svelte/animate";
  import { fade, scale } from "svelte/transition";
  import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
  import {
    forgetSearch,
    readRecentSearches,
    recentKey,
    rememberCreator,
    rememberSearch,
    type RecentSearch,
  } from "#lib/search/recent-searches.js";
  import CreatorAvatar from "#lib/search/CreatorAvatar.svelte";
  import CreatorResults from "#lib/search/CreatorResults.svelte";
  import CreatorRow from "#lib/search/CreatorRow.svelte";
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
  import { MEDIA_TYPE_OPTIONS } from "#lib/constants/media-types.js";
  import { enumParam } from "#lib/shell/url-params.js";
  import { type SelectOption } from "#lib/types/select-option.js";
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
  import { layout } from "#lib/shell/layout.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    BarcodeFormat,
    isNativeScanAvailable,
    scanNatively,
  } from "#lib/native/scan.js";
  import { isDiscBarcode, isIsbnBarcode } from "#lib/share/scan-codes.js";
  import { findMusicByBarcode } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import {
    SearchSelection,
    setSearchSelection,
  } from "#lib/search/search-selection.svelte.js";
  import { isPastedLink } from "#lib/share/share-link.js";
  import { Domain, type MediaType } from "@loomkeep/shared/enums";
  import { untrack } from "svelte";
  import NewBadge from "#lib/premium/NewBadge.svelte";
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
    if ((event.target as Element).closest("a")) rememberSearch(query);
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

  // The sous-filtre lives inside the bar itself (right edge), not below it —
  // Musique has no search-by criteria of its own yet.
  const TYPE_OPTIONS = [
    { label: m.common_all(), value: undefined },
    ...MEDIA_TYPE_OPTIONS,
  ];
  type BookMode = "title" | "isbn";
  const BOOK_MODE_OPTIONS: SelectOption<BookMode>[] = [
    { label: m.common_title(), value: "title" },
    { label: m.book_isbn(), value: "isbn" },
  ];

  let mediaType = $state<MediaType | undefined>(undefined);
  let bookMode = $state<BookMode>("title");
  let filterOpen = $state(false);
  let filterBtnEl = $state<HTMLButtonElement | null>(null);
  let filterMenuEl = $state<HTMLDivElement | null>(null);

  const hasFilter = $derived(
    domain === Domain.MEDIA || domain === Domain.BOOKS,
  );
  const filterLabel = $derived(
    domain === Domain.MEDIA
      ? (TYPE_OPTIONS.find((o) => o.value === mediaType)?.label ??
          m.common_all())
      : (BOOK_MODE_OPTIONS.find((o) => o.value === bookMode)?.label ??
          m.common_title()),
  );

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
  const headerTabs = $derived<SearchTab[]>([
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

  function closeFilter() {
    filterOpen = false;
  }

  // The filter menu is domain-specific — a stale open menu from the previous
  // domain would show the wrong options for a frame.
  $effect(() => {
    void domain;
    filterOpen = false;
  });

  $effect(() => {
    if (!filterOpen) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (filterMenuEl?.contains(target) || filterBtnEl?.contains(target)) {
        return;
      }
      closeFilter();
    }
    function onKeydown(e: KeyboardEvent) {
      if (e.key === "Escape") closeFilter();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });

  // ISBN barcode scan (mobile only): Google's scanner in the Android app,
  // else the web's — feature-detected since BarcodeDetector is
  // Chrome/Edge-only today; the trigger just doesn't render on browsers
  // without it rather than opening a scanner that can never decode anything.
  let scanOpen = $state(false);
  // What the open scanner reads: a book's ISBN, or a disc's barcode (MUS-70).
  let scanKind = $state<"isbn" | "disc">("isbn");
  const barcodeSupported =
    typeof window !== "undefined" &&
    (isNativeScanAvailable() || "BarcodeDetector" in window);

  const scannable = $derived(
    (domain === Domain.BOOKS || domain === Domain.MUSIC) &&
      barcodeSupported &&
      layout.compact,
  );

  function onIsbnScanned(isbn: string) {
    bookMode = "isbn";
    query = isbn;
  }

  async function scanIsbn() {
    if (!isNativeScanAvailable()) {
      scanKind = "isbn";
      scanOpen = true;
      return;
    }

    let code: string | null;
    try {
      code = await scanNatively(BarcodeFormat.Ean13);
    } catch {
      toast.error(m.scan_unavailable());
      return;
    }
    if (code === null) return;

    if (isIsbnBarcode(code)) onIsbnScanned(code);
    else toast.error(m.scan_isbn_invalid_code());
  }

  // A disc's barcode leads to its album's page, which offers to add it as
  // owned, in its format.
  const discMut = createApiMutation(() => ({
    mutate: (code: string) => findMusicByBarcode(code),
    onSuccess: (match) => {
      const params = new URLSearchParams({ scanned: "1" });
      if (match.format) params.set("format", match.format);
      void goto(
        `${workPath({ domain: "MUSIC", sourceId: match.sourceId })}?${params}`,
      );
    },
    errorToast: true,
  }));

  // The native scanner is open: another tap would start a second one.
  let discScanning = $state(false);

  async function scanDisc() {
    if (!isNativeScanAvailable()) {
      scanKind = "disc";
      scanOpen = true;
      return;
    }
    if (discScanning) return;

    let code: string | null;
    discScanning = true;
    try {
      code = await scanNatively([
        BarcodeFormat.Ean13,
        BarcodeFormat.UpcA,
        BarcodeFormat.Ean8,
      ]);
    } catch {
      toast.error(m.scan_unavailable());
      return;
    } finally {
      discScanning = false;
    }
    if (code === null) return;

    if (isDiscBarcode(code)) discMut.mutate(code);
    else toast.error(m.scan_disc_invalid_code());
  }

  // A new link while the page is open (the Android widget's categories): the
  // page stays mounted, so `initialDomain` alone wouldn't see it.
  $effect(() => {
    const linked = linkedTab(page.url.searchParams);
    if (linked) untrack(() => (domain = linked));
  });

  // The Android widget's scanner button (`?scan`). Mirroring the search into
  // the URL drops the parameter, so each tap on the widget scans once.
  $effect(() => {
    if (!page.url.searchParams.has("scan") || !barcodeSupported) return;
    untrack(() => {
      // The widget opens on books, unless it links the music tab.
      if (domain !== Domain.MUSIC) domain = "BOOKS";
      debouncedSyncUrl.call();
      void (domain === Domain.MUSIC ? scanDisc() : scanIsbn());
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
      scan={scannable
        ? {
            label:
              domain === Domain.MUSIC
                ? m.scan_disc_title()
                : m.scan_isbn_title(),
            disabled:
              domain === Domain.MUSIC && (discScanning || discMut.loading),
            onclick: domain === Domain.MUSIC ? scanDisc : scanIsbn,
          }
        : null} />
  {:else}
    <PageHeader
      back="/app"
      backInHistory
      backOnPhoneOnly
      icon="search"
      title={m.common_search()}
      class="mb-6" />

    <div
      class="guichet mb-5"
      style={`--domain-accent: ${domain === ALL || domain === MEMBERS ? "var(--accent)" : DOMAINS[domain].accent}`}>
      {#if showTabs}
        <div class="guichet-tabs no-scrollbar">
          {#if hasAllTab}
            <button
              type="button"
              class="guichet-tab"
              class:guichet-tab-active={domain === ALL}
              onclick={() => (domain = ALL)}>
              <Icon name="search" class="h-3.5 w-3.5" />
              {m.search_tab_all()}
            </button>
          {/if}
          {#each enabledTabs as tab (tab[0])}
            <button
              type="button"
              class="guichet-tab"
              class:guichet-tab-active={domain === tab[0]}
              onclick={() => (domain = tab[0])}>
              <Icon name={tab[1].icon} class="h-3.5 w-3.5" />
              {tab[1].label}
              {#if tab[1].comingSoon}
                <span class="guichet-tab-soon">{m.common_coming_soon()}</span>
              {/if}
            </button>
          {/each}
          {#if hasMembersTab}
            <button
              type="button"
              class="guichet-tab"
              class:guichet-tab-active={domain === MEMBERS}
              onclick={() => (domain = MEMBERS)}>
              <Icon name="users" class="h-3.5 w-3.5" />
              {m.members_title()}
              {#if isFeatureNew("member-search")}
                <NewBadge />
              {/if}
            </button>
          {/if}
        </div>
      {/if}

      <div class="guichet-bar" class:guichet-bar-solo={!showTabs}>
        <Icon name="search" class="text-dim h-5 w-5 shrink-0" />
        <div class="guichet-input-wrap">
          <input
            type="search"
            name="query"
            data-tab-focus
            aria-label={placeholder}
            enterkeyhint="search"
            {placeholder}
            bind:value={query}
            onkeydown={handleSearchKeydown}
            class="guichet-input" />

          {#if showTabs}
            <!-- Overlaid, not a flex sibling — as a real layout child it would
               steal width (and thus click area) from the input even while
               invisible, leaving a dead zone that doesn't focus it. -->
            <span class="guichet-hint hidden items-center gap-1 md:flex">
              <kbd>Tab</kbd>
              {m.search_domain_switch_hint()}
            </span>
          {/if}
        </div>

        {#if hasFilter}
          <div class="guichet-filter">
            <button
              type="button"
              bind:this={filterBtnEl}
              class="guichet-filter-btn"
              aria-expanded={filterOpen}
              onclick={() => (filterOpen = !filterOpen)}>
              {filterLabel}
              <Icon name="chevron-down" class="h-3 w-3" />
            </button>
            {#if filterOpen}
              <div
                bind:this={filterMenuEl}
                class="guichet-filter-menu shadow-xl">
                {#if domain === Domain.MEDIA}
                  {#each TYPE_OPTIONS as opt (opt.label)}
                    <button
                      type="button"
                      class="guichet-filter-option"
                      class:guichet-filter-option-active={mediaType ===
                        opt.value}
                      onclick={() => {
                        mediaType = opt.value;
                        closeFilter();
                      }}>
                      {opt.label}
                    </button>
                  {/each}
                {:else if domain === Domain.BOOKS}
                  {#each BOOK_MODE_OPTIONS as opt (opt.label)}
                    <button
                      type="button"
                      class="guichet-filter-option"
                      class:guichet-filter-option-active={bookMode ===
                        opt.value}
                      onclick={() => {
                        bookMode = opt.value;
                        closeFilter();
                      }}>
                      {opt.label}
                    </button>
                  {/each}
                {/if}
              </div>
            {/if}
          </div>
        {/if}

        {#if (domain === Domain.BOOKS || domain === Domain.MUSIC) && barcodeSupported && layout.compact}
          <button
            type="button"
            class="guichet-scan-btn"
            aria-label={domain === Domain.MUSIC
              ? m.scan_disc_title()
              : m.scan_isbn_title()}
            disabled={domain === Domain.MUSIC &&
              (discScanning || discMut.loading)}
            onclick={domain === Domain.MUSIC ? scanDisc : scanIsbn}>
            <Icon name="camera" class="h-4 w-4" />
          </button>
        {/if}
      </div>
    </div>
  {/if}

  {#if domain === MEMBERS}
    <MemberSearchPanel {query} />
  {:else if !query.trim() && !comingSoon && (recent.length > 0 || showDiscover)}
    {#if recent.length > 0}
      <section class={showDiscover ? "mb-8" : ""}>
        <h2
          class="text-dim v2:text-fg v2:font-display v2:text-xl v2:font-bold mb-2.5 text-sm font-semibold">
          {m.search_recent_title()}
        </h2>
        <ul class="flex flex-wrap gap-2">
          {#each recent as item (recentKey(item))}
            {@const label = typeof item === "string" ? item : item.name}
            <li
              class="recent-term"
              animate:flip={{ duration: reducedMotion ? 0 : 180 }}
              out:scale={{ duration: reducedMotion ? 0 : 120, start: 0.9 }}>
              {#if typeof item === "string"}
                <button
                  type="button"
                  class="recent-term-pick"
                  onclick={() => (query = item)}>
                  <Icon name="search" class="text-dim h-3.5 w-3.5 shrink-0" />
                  <span class="truncate">{item}</span>
                </button>
              {:else}
                <a
                  href={item.href}
                  class="recent-term-pick"
                  onclick={() => (recent = rememberCreator(item))}>
                  <CreatorAvatar hit={item} size="sm" />
                  <span class="truncate">{item.name}</span>
                </a>
              {/if}
              <button
                type="button"
                class="recent-term-forget"
                aria-label={m.search_recent_remove({ term: label })}
                title={m.search_recent_remove({ term: label })}
                onclick={() => (recent = forgetSearch(item))}>
                <Icon name="x" class="h-3.5 w-3.5" />
              </button>
            </li>
          {/each}
        </ul>
      </section>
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

{#if scanOpen && scanKind === "disc"}
  <ScanIsbnModal
    onclose={() => (scanOpen = false)}
    ondetect={(code) => discMut.mutate(code)}
    accept={isDiscBarcode}
    formats={["ean_13", "upc_a", "ean_8"]}
    title={m.scan_disc_title()}
    hint={m.scan_disc_hint()} />
{:else if scanOpen}
  <ScanIsbnModal onclose={() => (scanOpen = false)} ondetect={onIsbnScanned} />
{/if}

<style>
  .recent-term {
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    transition:
      border-color 0.2s ease,
      background-color 0.2s ease;
  }

  :global(html[data-ui="v2"]) .recent-term {
    border-color: transparent;
    border-radius: 10px;
  }

  :global(html[data-ui="v2"]) .recent-term:hover {
    background: var(--surface-2);
  }

  .recent-term:hover,
  .recent-term:focus-within {
    border-color: var(--accent);
  }

  .recent-term-pick {
    display: flex;
    min-width: 0;
    min-height: 2.5rem;
    align-items: center;
    gap: 0.45rem;
    padding-left: 0.85rem;
    font-size: 0.875rem;
    font-weight: 600;
  }

  .recent-term-forget {
    display: grid;
    width: 2.25rem;
    height: 2.5rem;
    flex-shrink: 0;
    place-items: center;
    color: var(--dim);
    transition: color 0.2s ease;
  }

  .recent-term-forget:hover {
    color: var(--fg);
  }

  /* "Le Guichet" — domain tabs sit like ticket stubs above the bar; the
     active one lifts and hands its color down as the bar's top edge, so the
     two read as one connected control instead of a filter row plus a
     separate input. */
  .guichet-tabs {
    display: flex;
    gap: 0.25rem;
    /* Padding gives the active tab's -2px lift *and* the global focus ring
       (2px outline + 2px offset = 4px, 6px on top where the lift adds to
       it) room to sit in without being clipped by `overflow-x: auto`, which
       forces the y-axis to clip too (CSS overflow computes the other axis
       to `auto` once one axis isn't `visible`). */
    padding: 6px 0 4px;
    /* Nothing on the sides: tabs that overflow stop at the bar's own edges,
       which is why their focus ring is inset. */
    margin: -6px 0 -4px;
    overflow-x: auto;
  }

  .guichet-tab:focus-visible {
    outline-offset: -2px;
  }

  .guichet-tab {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    position: relative;
    white-space: nowrap;
    border: 1px solid var(--border);
    border-bottom: none;
    border-radius: 0.625rem 0.625rem 0 0;
    background: var(--surface-2);
    color: var(--dim);
    padding: 0.5rem 0.75rem;
    font-size: 0.8rem;
    font-weight: 600;
    transition:
      color 0.2s ease,
      transform 0.15s ease;
  }

  /* On a phone the stubs share the row instead of running off its edge; they
     still scroll if a language's labels can't fit. */
  @media (max-width: 639px) {
    .guichet-tab {
      flex: 1 0 auto;
      justify-content: center;
      padding-inline: 0.4rem;
      font-size: 0.75rem;
    }

    .guichet-tab :global(svg) {
      display: none;
    }
  }

  .guichet-tab-active {
    background: var(--surface);
    color: var(--domain-accent);
    transform: translateY(-2px);
    box-shadow: 0 -2px 0 var(--domain-accent) inset;
  }

  .guichet-tab-soon {
    font-family: var(--font-mono);
    font-size: 0.55rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: var(--border);
    color: var(--dim);
    border-radius: 999px;
    padding: 0.1rem 0.35rem;
  }

  .guichet-bar {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border: 1px solid var(--border);
    border-top: 2.5px solid var(--domain-accent);
    border-radius: 0 0.875rem 0.875rem 0.875rem;
    background: var(--surface);
    padding: 0 0.5rem 0 1rem;
    transition:
      border-color 0.2s ease,
      border-top-color 0.25s ease,
      box-shadow 0.2s ease;
  }

  /* Focus state — the bar itself picks up the domain's color, not just the
     top edge, so typing reads as clearly "in" the control. Keyed off the
     *input's* own focus specifically (`:has()`), not `:focus-within` — the
     filter button also lives inside the bar and has its own focus/hover
     affordance, it shouldn't also light up the whole bar as if typing. */
  .guichet-bar:has(.guichet-input:focus) {
    border-color: var(--domain-accent);
    box-shadow: 0 0 0 3px
      color-mix(in srgb, var(--domain-accent) 16%, transparent);
  }

  .guichet-bar-solo {
    border-radius: 0.875rem;
  }

  .guichet-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
  }

  .guichet-input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    padding: 0.85rem 0;
    font-size: 0.95rem;
    color: var(--fg);
  }

  .guichet-input::placeholder {
    color: var(--dim);
  }

  /* The sous-filtre (type/mode) — a pill button flush inside the bar's
     right edge, opening a small menu, rather than a separate row of chips. */
  .guichet-filter {
    position: relative;
    flex: none;
  }

  .guichet-filter-btn {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    white-space: nowrap;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--fg);
    padding: 0.4rem 0.65rem;
    font-size: 0.78rem;
    font-weight: 600;
    transition: border-color 0.2s ease;
  }

  @media (hover: hover) {
    .guichet-filter-btn:hover {
      border-color: var(--domain-accent);
    }
  }

  .guichet-filter-menu {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 20;
    display: grid;
    gap: 0.1rem;
    min-width: 9.5rem;
    border: 1px solid var(--border);
    border-radius: 0.75rem;
    background: var(--surface);
    padding: 0.35rem;
  }

  .guichet-filter-option {
    text-align: left;
    border: none;
    border-radius: 0.5rem;
    background: none;
    color: var(--dim);
    padding: 0.45rem 0.6rem;
    font-size: 0.82rem;
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  @media (hover: hover) {
    .guichet-filter-option:hover {
      background: var(--surface-2);
      color: var(--fg);
    }
  }

  .guichet-filter-option-active {
    color: var(--domain-accent);
    font-weight: 600;
  }

  /* ISBN barcode scan trigger — mobile only, and only when the browser
     actually supports BarcodeDetector (see `barcodeSupported`). */
  .guichet-scan-btn {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.1rem;
    height: 2.1rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--dim);
    transition:
      color 0.2s ease,
      border-color 0.2s ease;
  }

  @media (hover: hover) {
    .guichet-scan-btn:hover {
      color: var(--fg);
      border-color: var(--domain-accent);
    }
  }

  /* Overlaid on the input's right edge, inside the bar, and only shown
     while the *input itself* has focus (not the filter button, which also
     sits inside the bar) — keyed off `.guichet-input:focus` via the
     adjacent-sibling combinator, no JS state needed. Absolutely positioned
     (not a flex sibling) so it never steals click area from the input
     underneath, even while invisible. */
  .guichet-hint {
    position: absolute;
    right: 0;
    top: 50%;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--dim);
    opacity: 0;
    transform: translate(-4px, -50%);
    transition:
      opacity 0.2s ease,
      transform 0.2s ease;
    pointer-events: none;
  }

  .guichet-input:focus + .guichet-hint {
    opacity: 1;
    transform: translate(0, -50%);
  }

  .guichet-hint kbd {
    font-family: inherit;
    border: 1px solid var(--border);
    border-bottom-width: 2px;
    border-radius: 4px;
    padding: 0.03rem 0.28rem;
    background: var(--surface-2);
  }

  @media (prefers-reduced-motion: reduce) {
    .guichet-tab-active {
      transform: none;
    }
    /* Keep the vertical centering (translateY), just drop the slide-in. */
    .guichet-hint,
    .guichet-input:focus + .guichet-hint {
      transform: translateY(-50%);
    }
  }
</style>
