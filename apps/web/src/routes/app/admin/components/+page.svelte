<script lang="ts">
  import { type BannerVariant } from "#lib/ui/banner-semantics.js";

  import Avatar from "#lib/ui/Avatar.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import Carousel from "#lib/ui/Carousel.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import FieldError from "#lib/ui/FieldError.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import AchievementMedallion from "#lib/gamification/AchievementMedallion.svelte";
  import QrCode from "#lib/ui/QrCode.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import PasswordInput from "#lib/auth/PasswordInput.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import PosterCard from "#lib/work/PosterCard.svelte";
  import PosterGrid from "#lib/work/PosterGrid.svelte";
  import PosterGridSkeleton from "#lib/work/PosterGridSkeleton.svelte";
  import ProgressBar from "#lib/ui/ProgressBar.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import RatingSlider from "#lib/reviews/RatingSlider.svelte";
  import RatingWave from "#lib/reviews/RatingWave.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import SectionRail from "#lib/ui/SectionRail.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import Wizard from "#lib/ui/Wizard.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { ProviderBrandKey } from "#lib/work/provider-brands.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Snippet } from "svelte";
  import { foldAdminSearch } from "#lib/admin/admin-search.js";
  import GenericStatsShowcase from "./GenericStatsShowcase.svelte";
  import StressShowcase from "./StressShowcase.svelte";
  import OverlayShowcase from "./OverlayShowcase.svelte";
  import InputShowcase from "./InputShowcase.svelte";
  import StateShowcase from "./StateShowcase.svelte";
  import SurfaceShowcase from "./SurfaceShowcase.svelte";
  import TagShowcase from "./TagShowcase.svelte";
  import DateShowcase from "./DateShowcase.svelte";
  import { ON_THEIR_PAGE, WINDOWS, windowName } from "./windows/examples";
  import WindowShowcase from "./windows/WindowShowcase.svelte";
  import MotionShowcase from "./MotionShowcase.svelte";
  import PageError from "#lib/ui/PageError.svelte";
  import WorkTile from "#lib/work/WorkTile.svelte";

  type ViewMode = "compact" | "comfortable";

  const WINDOW_NAMES = [
    ...Object.values(WINDOWS)
      .flat()
      .map((example) => example.path),
    ...Object.keys(ON_THEIR_PAGE),
  ].map(windowName);

  const SECTIONS = [
    { id: "windows", label: m.admin_components_family_windows() },
    { id: "foundations", label: m.admin_components_family_foundations() },
    { id: "forms", label: m.admin_components_family_forms() },
    { id: "feedback", label: m.admin_components_family_feedback() },
    { id: "overlays", label: m.admin_components_family_overlays() },
    { id: "content", label: m.admin_components_family_content() },
    {
      id: "statistics",
      label: m.admin_components_statistics(),
      navLabel: m.common_stats(),
    },
  ];

  const BUTTONS: {
    label: string;
    className: string;
    disabled?: boolean;
  }[] = [
    {
      label: m.admin_components_button_primary(),
      className: "btn btn-primary",
    },
    {
      label: "btn-primary-cartouche",
      className: "btn btn-primary btn-primary-cartouche",
    },
    {
      label: m.admin_components_button_secondary(),
      className: "btn btn-ghost",
    },
    { label: m.admin_components_button_danger(), className: "btn btn-danger" },
    { label: "btn-text", className: "btn-text" },
    { label: "link-accent", className: "link-accent" },
    { label: "btn-lg", className: "btn btn-primary btn-lg" },
    {
      label: m.common_unavailable(),
      className: "btn btn-primary",
      disabled: true,
    },
    {
      label: "btn-ghost disabled",
      className: "btn btn-ghost",
      disabled: true,
    },
    {
      label: "btn-danger disabled",
      className: "btn btn-danger",
      disabled: true,
    },
    { label: "btn-sm", className: "btn btn-primary btn-sm" },
  ];

  const SWATCH_GROUPS = [
    {
      label: "Palette",
      swatches: [
        "bg",
        "surface",
        "surface-2",
        "surface-2-hover",
        "border",
        "field",
        "fg",
        "soft",
        "dim",
        "accent",
        "accent-fg",
        "btn",
        "btn-hover",
        "btn-fg",
      ],
    },
    { label: "Semantic", swatches: ["success", "danger", "warning"] },
    {
      label: "Domains",
      swatches: [
        "stat-media",
        "stat-games",
        "stat-books",
        "stat-music",
        "stat-podcasts",
      ],
    },
    { label: "Tiers", swatches: ["tier-bronze", "tier-silver", "tier-gold"] },
  ];

  // Typed against IconName, so an icon added to the set has to be shown here.
  const ICONS = Object.keys({
    home: true,
    library: true,
    search: true,
    calendar: true,
    stats: true,
    user: true,
    users: true,
    "user-minus": true,
    activity: true,
    menu: true,
    sun: true,
    moon: true,
    check: true,
    star: true,
    gamepad: true,
    book: true,
    "book-open": true,
    info: true,
    "chevron-left": true,
    "chevron-right": true,
    "chevron-up": true,
    "chevron-down": true,
    download: true,
    bell: true,
    "bell-off": true,
    monitor: true,
    smartphone: true,
    plus: true,
    minus: true,
    trash: true,
    x: true,
    eye: true,
    "eye-off": true,
    shield: true,
    mail: true,
    database: true,
    gauge: true,
    archive: true,
    music: true,
    tv: true,
    podcast: true,
    boardgame: true,
    manga: true,
    refresh: true,
    gear: true,
    "menu-expand": true,
    "menu-collapse": true,
    pin: true,
    "pin-filled": true,
    forward: true,
    "mark-unread": true,
    message: true,
    flag: true,
    reply: true,
    list: true,
    grip: true,
    edit: true,
    "dots-horizontal": true,
    "dots-vertical": true,
    share: true,
    "qr-code": true,
    camera: true,
    globe: true,
    link: true,
    logout: true,
    sparkles: true,
    lock: true,
    warning: true,
    play: true,
    pause: true,
    trophy: true,
    question: true,
    flame: true,
    compass: true,
    layout: true,
    resize: true,
    maximize: true,
    minimize: true,
    external: true,
    "divider-horizontal": true,
    "divider-vertical": true,
    hourglass: true,
    volume: true,
    "volume-off": true,
    timer: true,
    mask: true,
    ghost: true,
    footprint: true,
    "shooting-star": true,
    "circle-arrow": true,
    "arrow-right": true,
    pumpkin: true,
    crown: true,
    key: true,
    copy: true,
    smile: true,
    keyboard: true,
    send: true,
    rss: true,
    table: true,
    wall: true,
    rows: true,
    grid: true,
    "circle-check": true,
    sliders: true,
    at: true,
    heart: true,
    "thumbs-up": true,
    "user-plus": true,
    "user-check": true,
    "list-plus": true,
    clapperboard: true,
    ticket: true,
    "check-check": true,
  } satisfies Record<IconName, true>) as IconName[];

  const BANNERS: { variant: BannerVariant; message: string }[] = [
    { variant: "info", message: m.admin_components_banner_info() },
    { variant: "neutral", message: m.admin_components_banner_neutral() },
    { variant: "warning", message: m.admin_components_banner_warning() },
    { variant: "error", message: m.admin_components_banner_error() },
  ];

  const PROGRESS = [
    {
      label: m.admin_components_progress_started(),
      value: 18,
      fillClass: "bg-accent",
    },
    {
      label: m.admin_components_progress_active(),
      value: 62,
      fillClass: "bg-accent",
    },
    {
      label: m.admin_components_progress_complete(),
      value: 100,
      fillClass: "bg-success",
    },
    {
      label: m.admin_components_progress_danger(),
      value: 84,
      fillClass: "bg-danger",
    },
  ];

  const PROVIDERS: ProviderBrandKey[] = [
    "tmdb",
    "omdb",
    "igdb",
    "openlibrary",
    "musicbrainz",
    "metacritic",
    "trakt",
    "letterboxd",
    "simkl",
    "myanimelist",
    "goodreads",
    "storygraph",
    "babelio",
    "steam",
    "tvtime",
    "justwatch",
    "coverartarchive",
  ];
  const LONG_CAROUSEL_ITEMS = Array.from({ length: 30 }, (_, i) => `${i + 1}`);
  const CAROUSEL_ITEMS = [
    m.admin_components_sample_title_one(),
    m.admin_components_sample_title_two(),
    m.admin_components_sample_title_three(),
    m.admin_components_sample_title_four(),
    m.admin_components_sample_title_five(),
    m.admin_components_sample_title_six(),
    m.admin_components_sample_title_seven(),
    m.admin_components_sample_title_eight(),
    m.admin_components_sample_title_nine(),
    m.admin_components_sample_title_ten(),
  ];

  let password = $state("Loomkeep-2026");
  let notificationsEnabled = $state(true);
  let viewMode = $state<ViewMode>("compact");
  let genres = $state<string[]>(["drama"]);
  let sources = $state<string[]>(["tmdb", "igdb"]);
  let longSelection = $state<string[]>(["long"]);
  let rating = $state<number | null>(7);
  let wizardStep = $state(0);

  const GENRE_OPTIONS = [
    { value: "drama", label: m.admin_components_option_drama() },
    { value: "comedy", label: m.admin_components_option_comedy() },
    { value: "documentary", label: m.admin_components_option_documentary() },
    { value: "animation", label: m.admin_components_option_animation() },
    { value: "long", label: m.admin_components_option_long() },
  ];
  const SOURCE_OPTIONS = [
    { value: "tmdb", label: "TMDB" },
    { value: "igdb", label: "IGDB" },
    { value: "musicbrainz", label: "MusicBrainz" },
  ];

  let componentSearch = $state("");
  let activeSection = $state("windows");
  function specimenId(name: string) {
    return (
      "specimen-" +
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    );
  }
  function matches(text: string) {
    return foldAdminSearch(text).includes(
      foldAdminSearch(componentSearch).trim().replace(/^\./, ""),
    );
  }
  // Searching for the section's own name shows all of it.
  const windowMatches = (name: string) =>
    matches(name) || matches(m.admin_components_family_windows());
  const sectionTerms: Record<string, string> = {
    windows: WINDOW_NAMES.join(" "),
    foundations:
      "Tokens Bricolage Hanken btn btn-icon btn-icon-bordered chip Pill badges KeyCap NewBadge BetaBadge EarlyAccessBadge PremiumLockBadge Icon figure-tile setting-rows BlockRow BrandMark Wordmark SealedEnvelope " +
      SWATCH_GROUPS.flatMap((group) => group.swatches).join(" ") +
      " " +
      BUTTONS.map((button) => button.className).join(" ") +
      " " +
      ICONS.join(" "),
    forms:
      "input FieldError PasswordInput PasswordRequirements Switch SegmentedControl Tabs TabPanels Combobox AnimatedNumberInput DateField DateRangeField DateTimeField BirthDateField Calendar Wizard ModalFormActions stress",
    feedback:
      "Banner ProgressBar EmptyState EmptyArt CardRowSkeleton KpiStripSkeleton RankBarsSkeleton loading SeeMore ClampedText LoadMoreButton QueryErrorBanner RollingNumber CountFlash BusyLabel CopyLabel FavoriteStar AlertBell EmoteCount SwapText CountUp PickedTick AnimatedHeight PageError",
    overlays:
      "Modal Drawer Dropdown DropdownSubmenu Tooltip Toast FocusOverlay Lightbox SidePanel stress",
    content:
      "Avatar RelativeTime Poster PosterGrid PosterCard WorkTile SwipeDeck ProviderMark RatingSlider RatingWave AchievementMedallion QrCode Carousel",
    statistics:
      "Figure StatFigure KpiStrip RankBars HistogramBars Columns LineChart StackedBar YearHeatmap CountryMap InsufficientDataNotice TrendChart",
  };
  function sectionMatches(id: string) {
    return matches(
      sectionTerms[id] +
        " " +
        SECTIONS.find((section) => section.id === id)?.label,
    );
  }
  function specimenMatches(name: string, detail: string | null) {
    const extra =
      name === "Icon"
        ? ICONS.join(" ")
        : name === ".btn"
          ? BUTTONS.map((button) => button.className).join(" ") +
            " btn-icon btn-icon-bordered"
          : name === "Tokens"
            ? SWATCH_GROUPS.flatMap((group) => group.swatches).join(" ") +
              " Bricolage Hanken"
            : "";
    return matches(`${name} ${detail ?? ""} ${extra}`);
  }
  const matchCount = $derived(
    SECTIONS.filter((section) => sectionMatches(section.id)).length,
  );
  const sectionNavItems = $derived(
    SECTIONS.flatMap((section) =>
      sectionMatches(section.id)
        ? [
            {
              id: section.id,
              label: section.navLabel ?? section.label,
              href: `#${section.id}`,
            },
          ]
        : [],
    ),
  );
  $effect(() => {
    void componentSearch;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (entry) activeSection = entry.target.id;
      },
      { rootMargin: "-10% 0px -65% 0px", threshold: 0 },
    );
    for (const section of SECTIONS) {
      const element = document.getElementById(section.id);
      if (element && !element.hidden) observer.observe(element);
    }
    return () => observer.disconnect();
  });
  const relativeDate = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
</script>

{#snippet specimen(name: string, detail: string | null, children: Snippet)}
  {#if specimenMatches(name, detail)}
    <article
      id={specimenId(name)}
      class="border-border scroll-mt-6 border-t pt-8 first:border-t-0 first:pt-0"
      data-specimen={name}>
      <div
        class="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 class="font-display text-lg font-bold">
          <a class="hover:text-accent" href={"#" + specimenId(name)}>{name}</a>
        </h3>
        {#if detail}<p class="text-dim text-sm">{detail}</p>{/if}
      </div>
      {@render children()}
    </article>
  {/if}
{/snippet}

{#snippet familyHeading(title: string, description: string)}
  <div class="mb-7">
    <h2 class="font-display text-2xl font-extrabold tracking-tight md:text-3xl">
      {title}
    </h2>
    <p class="text-dim mt-1 max-w-2xl">{description}</p>
  </div>
{/snippet}

<div>
  <PageHeader
    icon="compass"
    title={m.admin_components_title()}
    back="/app/admin"
    class="mb-5" />

  <input
    type="search"
    bind:value={componentSearch}
    enterkeyhint="search"
    aria-label={m.admin_components_search()}
    placeholder={m.admin_components_search()}
    class="input mb-6" />
  {#if !matchCount}<EmptyState>{m.admin_no_matches()}</EmptyState>{/if}
  <div class="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
    <aside class="mb-8 min-w-0 lg:sticky lg:top-8 lg:mb-0 lg:self-start">
      <SectionRail
        label={m.admin_components_section_navigation()}
        items={sectionNavItems}
        activeId={sectionNavItems.some((item) => item.id === activeSection)
          ? activeSection
          : (sectionNavItems[0]?.id ?? "")} />
    </aside>

    <div class="min-w-0 space-y-16 md:space-y-20">
      <section
        id="windows"
        hidden={!sectionMatches("windows")}
        class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_family_windows(),
          m.admin_components_windows_desc(),
        )}
        <WindowShowcase matches={windowMatches} />
      </section>

      <section
        id="foundations"
        hidden={!sectionMatches("foundations")}
        class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_family_foundations(),
          m.admin_components_foundations_desc(),
        )}
        <div class="space-y-8">
          {@render specimen(
            "Tokens",
            m.admin_components_tokens_detail(),
            tokens,
          )}
          {@render specimen(
            ".btn",
            m.admin_components_buttons_detail(),
            buttons,
          )}
          {@render specimen("Icon", m.admin_components_icons_detail(), icons)}
          {@render specimen(
            ".chip + Pill + badges + KeyCap",
            m.admin_components_badges_detail(),
            badges,
          )}
          {@render specimen(
            ".figure-tile + .setting-rows + BlockRow",
            null,
            surfaces,
          )}
          {@render specimen(
            "BrandMark + Wordmark + SealedEnvelope",
            null,
            brand,
          )}
        </div>
      </section>

      <section id="forms" hidden={!sectionMatches("forms")} class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_family_forms(),
          m.admin_components_forms_desc(),
        )}
        <div class="space-y-8">
          {@render specimen(
            ".input + FieldError",
            m.admin_components_inputs_detail(),
            fields,
          )}
          {@render specimen(
            "PasswordInput",
            m.admin_components_password_detail(),
            passwordField,
          )}
          {@render specimen("PasswordRequirements", null, passwordRules)}
          {@render specimen(
            "Switch + SegmentedControl",
            m.admin_components_controls_detail(),
            controls,
          )}
          {@render specimen("Tabs + TabPanels + SegmentedControl", null, tabs)}
          {@render specimen(
            "Combobox",
            m.admin_components_combobox_detail(),
            comboboxes,
          )}
          {@render specimen("AnimatedNumberInput", null, numberInputs)}
          {@render specimen(
            "DateField + DateTimeField + BirthDateField + DateRangeField + Calendar",
            null,
            dates,
          )}
          {@render specimen(
            "Stress Combobox Banner EmptyState CardRowSkeleton",
            m.admin_components_stress(),
            stress,
          )}
          {@render specimen(
            "Wizard",
            m.admin_components_wizard_detail(),
            wizard,
          )}
          {@render specimen("ModalFormActions", null, formActions)}
        </div>
      </section>

      <section
        id="feedback"
        hidden={!sectionMatches("feedback")}
        class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_family_feedback(),
          m.admin_components_feedback_desc(),
        )}
        <div class="space-y-8">
          {@render specimen(
            "Banner",
            m.admin_components_banner_detail(),
            banners,
          )}
          {@render specimen(
            "ProgressBar",
            m.admin_components_progress_detail(),
            progressBars,
          )}
          {@render specimen(
            "EmptyState",
            m.admin_components_empty_detail(),
            emptyState,
          )}
          {@render specimen("EmptyState + EmptyArt", null, emptyArts)}
          {@render specimen(
            "CardRowSkeleton",
            m.admin_components_loading_detail(),
            loadingState,
          )}
          {@render specimen(
            "KpiStripSkeleton + RankBarsSkeleton",
            null,
            skeletons,
          )}
          {@render specimen(
            "SeeMore + ClampedText + LoadMoreButton + QueryErrorBanner",
            null,
            more,
          )}
          {@render specimen("RollingNumber + CountFlash", null, numbers)}
          {@render specimen(
            "BusyLabel + CopyLabel + FavoriteStar + AlertBell + EmoteCount",
            null,
            livelyButtons,
          )}
          {@render specimen(
            "SwapText + CountUp + PickedTick + AnimatedHeight",
            null,
            livelyValues,
          )}
          {@render specimen("PageError", null, pageError)}
        </div>
      </section>

      <section
        id="overlays"
        hidden={!sectionMatches("overlays")}
        class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_family_overlays(),
          m.admin_components_overlays_desc(),
        )}
        <div>
          <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="font-display text-lg font-bold">
              Modal, Drawer, SidePanel, Dropdown, DropdownSubmenu, Tooltip,
              Toast
            </h3>
            <p class="text-dim text-sm">
              {m.admin_components_overlays_detail()}
            </p>
          </div>
          <OverlayShowcase />
        </div>
      </section>

      <section
        id="content"
        hidden={!sectionMatches("content")}
        class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_family_content(),
          m.admin_components_content_desc(),
        )}
        <div class="space-y-8">
          {@render specimen(
            "Avatar + RelativeTime",
            m.admin_components_identity_detail(),
            identity,
          )}
          {@render specimen(
            "Poster",
            m.admin_components_poster_detail(),
            posters,
          )}
          {@render specimen("WorkTile", null, workTiles)}
          {@render specimen("SwipeDeck", null, deck)}
          {@render specimen(
            "PosterGrid + PosterCard",
            m.admin_components_poster_grid_detail(),
            posterCollections,
          )}
          {@render specimen(
            "ProviderMark",
            m.admin_components_provider_detail(),
            providers,
          )}
          {@render specimen(
            isUiV2() ? "RatingWave" : "RatingSlider",
            m.admin_components_rating_detail(),
            ratings,
          )}
          {@render specimen("AchievementMedallion", null, medallions)}
          {@render specimen("QrCode", null, qrCode)}
          {@render specimen(
            "Carousel",
            m.admin_components_carousel_detail(),
            carousel,
          )}
          {@render specimen(
            "Carousel",
            m.admin_components_carousel_dots_detail(),
            longCarousel,
          )}
        </div>
      </section>
      <section
        id="statistics"
        hidden={!sectionMatches("statistics")}
        class="scroll-mt-6">
        {@render familyHeading(
          m.admin_components_statistics(),
          m.admin_components_content_desc(),
        )}
        <div>
          <GenericStatsShowcase query={componentSearch} />
        </div>
      </section>
    </div>
  </div>
</div>

{#snippet tokens()}
  <div class="grid gap-6">
    <div class="space-y-2">
      <p class="font-display text-2xl font-extrabold">Bricolage Grotesque</p>
      <p>Hanken Grotesk. {m.admin_components_body_sample()}</p>
    </div>
    <div class="grid gap-5">
      {#each SWATCH_GROUPS.map( (group) => ({ ...group, swatches: group.swatches.filter((swatch) => !componentSearch || matches(swatch) || matches("Tokens")) }) ).filter((group) => group.swatches.length) as group (group.label)}
        <section>
          <p class="mb-2 text-sm font-semibold">{group.label}</p>
          <div class="flex flex-wrap gap-x-4 gap-y-2.5">
            {#each group.swatches as swatch (swatch)}
              <span class="flex items-center gap-2">
                <span
                  class="border-border h-7 w-7 rounded-lg border"
                  style:background={`var(--${swatch})`}></span>
                <code class="text-dim text-xs">{swatch}</code>
              </span>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet buttons()}
  <div class="flex flex-wrap items-center gap-3">
    {#each BUTTONS.filter((button) => !componentSearch || matches(button.className) || matches(".btn")) as button (button.label)}
      <button type="button" class={button.className} disabled={button.disabled}>
        {button.label}
      </button>
    {/each}
    <button type="button" class="btn-icon" aria-label={m.common_edit()}>
      <Icon name="edit" class="h-3.5 w-3.5" />
    </button>
    <button
      type="button"
      class="btn-icon-bordered"
      aria-label={m.common_edit()}>
      <Icon name="edit" class="h-4 w-4" />
    </button>
  </div>
{/snippet}

{#snippet icons()}
  <div
    class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-2 gap-y-1">
    {#each ICONS.filter((icon) => !componentSearch || matches(icon) || matches("Icon")) as icon (icon)}
      <div class="flex min-w-0 items-center gap-2.5 py-1.5">
        <Icon name={icon} class="h-5 w-5 shrink-0" />
        <code class="text-dim min-w-0 truncate text-xs" title={icon}>
          {icon}
        </code>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet badges()}<TagShowcase />{/snippet}

{#snippet surfaces()}<SurfaceShowcase />{/snippet}

{#snippet fields()}
  <div class="grid gap-4 sm:grid-cols-3">
    <label class="space-y-1.5 text-sm font-semibold">
      {m.common_title()}
      <input class="input mt-1.5" value={m.admin_components_field_value()} />
    </label>
    <label class="space-y-1.5 text-sm font-semibold">
      {m.admin_components_field_disabled()}
      <input
        class="input mt-1.5"
        value={m.admin_components_field_value()}
        disabled />
    </label>
    <label class="space-y-1.5 text-sm font-semibold">
      {m.admin_components_field_error()}
      <input
        class="input border-danger mt-1.5"
        aria-invalid="true"
        aria-describedby="catalogue-field-error" />
      <FieldError
        id="catalogue-field-error"
        message={m.admin_components_field_error_message()} />
    </label>
  </div>
{/snippet}

{#snippet passwordField()}
  <div class="max-w-md">
    <PasswordInput
      bind:value={password}
      ariaLabel={m.admin_components_password_label()} />
  </div>
{/snippet}

{#snippet controls()}
  <div class="flex flex-wrap items-center gap-5">
    <label class="flex items-center gap-3 text-sm font-semibold">
      <Switch
        checked={notificationsEnabled}
        onChange={(value) => (notificationsEnabled = value)}
        label={m.admin_components_switch_label()} />
      {m.admin_components_switch_label()}
    </label>
    <Switch
      checked={false}
      onChange={() => {}}
      disabled
      label={m.admin_components_switch_disabled()} />
    <SegmentedControl
      options={[
        { value: "compact", label: m.admin_components_segment_compact() },
        {
          value: "comfortable",
          label: m.admin_components_segment_comfortable(),
        },
      ]}
      value={viewMode}
      onChange={(value) => (viewMode = value)} />
  </div>
{/snippet}

{#snippet comboboxes()}
  <div class="flex flex-wrap gap-3">
    <Combobox
      label={m.admin_components_combobox_genre()}
      options={GENRE_OPTIONS}
      values={genres}
      searchable
      searchPlaceholder={m.admin_components_combobox_search()}
      onChange={(values) => (genres = values)} />
    <Combobox
      label={m.admin_components_combobox_sources()}
      options={SOURCE_OPTIONS}
      values={sources}
      multiselect
      onChange={(values) => (sources = values)} />
    <Combobox
      label={m.admin_components_field_disabled()}
      options={GENRE_OPTIONS}
      disabled
      onChange={() => {}} />
    <Combobox
      label={m.admin_components_combobox_long_label()}
      options={GENRE_OPTIONS}
      values={longSelection}
      onChange={(values) => (longSelection = values)} />
  </div>
{/snippet}

{#snippet wizard()}
  <div class="max-w-2xl">
    <Wizard
      steps={[
        { id: "select", label: m.admin_components_wizard_step_select() },
        { id: "review", label: m.admin_components_wizard_step_review() },
        { id: "finish", label: m.common_finish() },
      ]}
      activeIndex={wizardStep}
      onBack={() => (wizardStep = Math.max(0, wizardStep - 1))}
      onNext={() => (wizardStep = Math.min(2, wizardStep + 1))}
      onFinish={() => (wizardStep = 0)}
      onJump={(index) => (wizardStep = index)}>
      <p class="text-dim text-sm">{m.admin_components_wizard_body()}</p>
    </Wizard>
  </div>
{/snippet}

{#snippet banners()}
  <div class="grid gap-3 sm:grid-cols-2">
    {#each BANNERS as banner (banner.variant)}
      <Banner variant={banner.variant}>{banner.message}</Banner>
    {/each}
  </div>
{/snippet}

{#snippet progressBars()}
  <div class="grid gap-4 sm:grid-cols-2">
    {#each PROGRESS as progress (progress.label)}
      <div>
        <div class="mb-1.5 flex justify-between gap-3 text-xs">
          <span>{progress.label}</span>
          <span class="timecode">{progress.value}%</span>
        </div>
        <ProgressBar
          value={progress.value}
          label={progress.label}
          fillClass={progress.fillClass} />
      </div>
    {/each}
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState class="py-9">
    <Icon name="library" class="text-accent mx-auto mb-3 h-7 w-7" />
    <p class="font-display font-bold">{m.admin_components_empty_title()}</p>
    <p class="mt-1 text-sm">{m.admin_components_empty_body()}</p>
  </EmptyState>
{/snippet}

{#snippet loadingState()}
  <CardRowSkeleton count={2} />
{/snippet}

{#snippet identity()}
  <div class="flex flex-wrap items-center gap-5">
    <div class="flex items-center gap-2">
      <Avatar seed="Alice" size={40} />
      <Avatar seed="Bastien" size={40} />
      <Avatar seed="Chloé" size={40} />
    </div>
    <span class="text-dim text-sm">
      <RelativeTime iso={relativeDate} class="timecode" />
    </span>
  </div>
{/snippet}

{#snippet posters()}
  <div class="grid max-w-md grid-cols-2 gap-4 sm:grid-cols-3">
    {#each CAROUSEL_ITEMS.slice(0, 3) as title, index (title)}
      <div class="card">
        <Poster {title} alt="" adult={index === 2} />
        <p class="truncate p-3 text-sm font-semibold">{title}</p>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet posterCollections()}
  <div class="space-y-6">
    <PosterGrid>
      {#each CAROUSEL_ITEMS.slice(0, 4) as title, index (title)}
        <PosterCard
          href="#content"
          src={null}
          {title}
          favorite={index === 0}
          meta={posterMeta} />
      {/each}
    </PosterGrid>
    <PosterGridSkeleton count={5} />
  </div>
{/snippet}

{#snippet posterMeta()}
  <span class="text-dim text-xs">{m.admin_components_sample_meta()}</span>
{/snippet}

{#snippet providers()}
  <div class="flex flex-wrap gap-4">
    {#each PROVIDERS as provider (provider)}
      <span
        class="border-border bg-surface-2 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
        <ProviderMark brand={provider} decorative />
        {provider}
      </span>
    {/each}
    <span
      class="border-border bg-surface-2 flex max-w-sm items-start gap-2 rounded-lg border px-3 py-2 text-sm">
      <ProviderMark
        brand="openlibrary"
        decorative
        class="mt-0.5 h-4 w-4 shrink-0" />
      <span class="wrap-anywhere">
        {m.admin_components_provider_long_name()}
      </span>
    </span>
  </div>
{/snippet}

{#snippet ratings()}
  <div class="max-w-lg">
    {#if isUiV2()}
      <RatingWave value={rating} onChange={(value) => (rating = value)} />
    {:else}
      <RatingSlider value={rating} onChange={(value) => (rating = value)} />
    {/if}
  </div>
{/snippet}

{#snippet carousel()}
  <Carousel
    items={CAROUSEL_ITEMS}
    keyOf={(item) => item}
    label={m.admin_components_carousel_label()}>
    {#snippet card(title)}
      <div class="card w-32">
        <Poster {title} alt="" />
        <p class="truncate p-3 text-xs font-semibold">{title}</p>
      </div>
    {/snippet}
  </Carousel>
{/snippet}

{#snippet longCarousel()}
  <div class="max-w-sm">
    <Carousel
      items={LONG_CAROUSEL_ITEMS}
      keyOf={(item) => item}
      label={m.admin_components_carousel_label()}
      alwaysDots>
      {#snippet card(title)}
        <div class="card w-32">
          <Poster {title} alt="" />
          <p class="truncate p-3 text-xs font-semibold">{title}</p>
        </div>
      {/snippet}
    </Carousel>
  </div>
{/snippet}

{#snippet stress()}<StressShowcase />{/snippet}

{#snippet brand()}<MotionShowcase part="brand" />{/snippet}
{#snippet dates()}<DateShowcase />{/snippet}
{#snippet livelyButtons()}<MotionShowcase part="buttons" />{/snippet}
{#snippet livelyValues()}<MotionShowcase part="values" />{/snippet}
{#snippet deck()}<MotionShowcase part="deck" />{/snippet}

{#snippet pageError()}
  <PageError
    message={m.admin_components_banner_error()}
    icon="warning"
    backHref="/app/admin"
    backLabel={m.common_back()} />
{/snippet}

{#snippet workTiles()}
  <div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
    <WorkTile
      href="#specimen-worktile"
      title={m.admin_components_sample_title_one()}
      coverUrl={null}
      meta="2026"
      onAdd={() => {}} />
    <WorkTile
      href="#specimen-worktile"
      title={m.admin_components_sample_title_two()}
      coverUrl={null}
      status={{ domain: "GAMES", status: "PLAYING" }}
      meta="2024" />
    <WorkTile
      href="#specimen-worktile"
      title={m.admin_components_sample_title_three()}
      coverUrl={null}
      square
      note={m.admin_components_sample_meta()} />
  </div>
{/snippet}

{#snippet passwordRules()}<InputShowcase part="password" />{/snippet}
{#snippet tabs()}<InputShowcase part="tabs" />{/snippet}
{#snippet numberInputs()}<InputShowcase part="numbers" />{/snippet}
{#snippet formActions()}<InputShowcase part="actions" />{/snippet}
{#snippet emptyArts()}<StateShowcase part="empty" />{/snippet}
{#snippet skeletons()}<StateShowcase part="skeletons" />{/snippet}
{#snippet more()}<StateShowcase part="more" />{/snippet}
{#snippet numbers()}<StateShowcase part="numbers" />{/snippet}

{#snippet medallions()}
  <div class="flex flex-wrap items-center gap-4">
    <AchievementMedallion icon="trophy" tier="gold" size="lg" />
    <AchievementMedallion icon="flame" tier="gold" />
    <AchievementMedallion icon="compass" tier="silver" />
    <AchievementMedallion icon="book" tier="bronze" />
    <AchievementMedallion icon="question" tier={null} />
    <AchievementMedallion icon="star" tier="bronze" size="sm" />
  </div>
{/snippet}

{#snippet qrCode()}
  <div class="flex flex-wrap gap-4">
    <QrCode text="https://loomkeep.app" class="h-36 w-36" />
    <QrCode text="" class="h-36 w-36" />
  </div>
{/snippet}
