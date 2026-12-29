<script lang="ts">
  import { browser } from "$app/env";
  import { slide } from "svelte/transition";
  import { getShowcase } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    ANDROID_APK_URL,
    DOCS_URL,
    GITHUB_REPO_URL,
  } from "#lib/constants/external-links.js";
  import { m } from "#lib/paraglide/messages.js";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import SeasonDecor from "#lib/seasons/SeasonDecor.svelte";
  import SkipLink from "#lib/shell/SkipLink.svelte";
  import BrandMark from "#lib/ui/BrandMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { projector } from "#lib/ui/projector.js";
  import { theme } from "#lib/ui/theme.svelte.js";
  import Wordmark from "#lib/ui/Wordmark.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { FAQ, MOBILE_FEATURES } from "./landing-content";
  import { PENDING_WALL, trendingWall } from "./landing-wall";
  import LandingDemo from "./LandingDemo.svelte";
  import LandingDomains from "./LandingDomains.svelte";
  import LandingFooter from "./LandingFooter.svelte";
  import LandingImport from "./LandingImport.svelte";

  // Someone else's instance keeps what presents the app, and drops what speaks
  // for loomkeep.app: the comparison, the promises and the questions.
  const hosted = isHostedInstance();

  // The sign-in wall's covers: the same request, already answered when a
  // visitor goes on to sign up.
  const showcase = createApiQuery(() => ({
    key: keys.showcase(),
    fetch: getShowcase,
    retry: 0,
    // Not before the session is known: finding none empties the query cache,
    // and an answer still on its way is lost with it. Never on the server
    // either, where a query would fill a cache every visitor shares.
    enabled: browser && bootstrap.ready,
  }));
  const wall = $derived(
    browser && (showcase.data || showcase.error)
      ? trendingWall(showcase.data?.posters ?? [])
      : PENDING_WALL,
  );

  // "What if it stops?" has its own section here.
  const QUESTIONS = FAQ.filter((item) => item.id !== "solo");

  const PROMISES = [
    {
      name: m.landing_open_export_name,
      what: m.landing_open_export_what,
    },
    {
      name: m.landing_open_code_name,
      what: m.landing_open_code_what,
      link: m.landing_source_cta,
      href: GITHUB_REPO_URL,
      event: "cta-final-selfhost",
    },
    {
      name: m.landing_open_host_name,
      what: m.landing_open_host_what,
      link: m.landing_selfhost_guide_cta,
      href: `${DOCS_URL}/self-hosting/installation/`,
      event: "cta-final-selfhost-guide",
    },
  ];

  let openFaq = $state<string | null>(null);

  // The signed-out buttons render right away; before /api/config answers we
  // assume registration is open, the common case, so nothing jumps in later.
  const showRegister = $derived(
    !bootstrap.ready || appConfig.registrationEnabled,
  );
</script>

{#snippet primaryCta(label: string, event: string)}
  {#if auth.isLoggedIn}
    <a
      href="/app"
      class="btn btn-primary btn-lg"
      data-umami-event="{event}-open-app">
      {m.landing_open_app()}
    </a>
  {:else if showRegister}
    <a href="/register" class="btn btn-primary btn-lg" data-umami-event={event}>
      {label}
    </a>
  {:else}
    <a
      href="/login"
      class="btn btn-primary btn-lg"
      data-umami-event="{event}-login">
      {m.common_login()}
    </a>
  {/if}
{/snippet}

{#snippet importCta()}
  {@render primaryCta(m.landing_import_cta(), "cta-import-register")}
{/snippet}

<SkipLink />

<div class="relative min-h-svh">
  <header class="absolute inset-x-0 top-0 z-10">
    <div
      class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 md:py-5">
      <!-- A self-host's name arrives with the config: nothing rather than
             Loomkeep's name swapping under the visitor's eyes. -->
      <a
        href="/"
        class="font-display flex min-h-11 min-w-0 items-center gap-2.5 text-xl font-extrabold tracking-tight"
        class:invisible={!hosted && !bootstrap.ready}>
        {#if appConfig.instanceName}
          <span class="truncate">{appConfig.instanceName}</span>
        {:else}
          <span class="relative shrink-0">
            <BrandMark class="h-8 w-8" />
            <span class="absolute top-0 left-2 h-10 w-10">
              <SeasonDecor slot="logo" />
            </span>
          </span>
          <!-- The mark alone where the name would run into the buttons. -->
          <span class="flex max-[359px]:sr-only"><Wordmark /></span>
        {/if}
      </a>

      <div class="md:bg-bg/85 flex shrink-0 items-center gap-1 rounded-xl p-1">
        <nav aria-label={m.landing_nav_label()} class="mr-1 hidden md:flex">
          <a href="#import" class="nav-link">{m.common_import_action()}</a>
          {#if hosted}
            <a href="#open" class="nav-link">
              {m.landing_footer_link_selfhost()}
            </a>
          {/if}
        </nav>

        <button
          type="button"
          onclick={() => theme.toggle()}
          aria-label={m.landing_theme_toggle()}
          title={m.landing_theme_toggle()}
          class="text-soft hover:bg-hover hover:text-fg grid h-11 w-11 place-items-center rounded-[10px] transition-colors duration-150">
          <Icon name={theme.mode === "dark" ? "sun" : "moon"} class="h-5 w-5" />
        </button>

        {#if auth.isLoggedIn}
          <a
            href="/app"
            class="btn btn-primary"
            data-umami-event="cta-nav-open-app">
            {m.landing_open_app()}
          </a>
        {:else}
          <a
            href="/login"
            class="btn btn-ghost"
            data-umami-event="cta-nav-login">
            {m.common_login()}
          </a>
          {#if showRegister}
            <a
              href="/register"
              data-umami-event="cta-nav-register"
              class="btn btn-primary ml-1 hidden lg:inline-flex">
              {m.common_register()}
            </a>
          {/if}
        {/if}
      </div>
    </div>
  </header>

  <main id="main" class="outline-none">
    <section {@attach projector} class="relative overflow-hidden">
      <div
        class="absolute -inset-x-15 -inset-y-22 grid -rotate-4 grid-cols-4 content-start gap-3 select-none md:grid-cols-6 lg:grid-cols-8"
        aria-hidden="true">
        {#each wall as work, index (index)}
          <Poster
            src={work.cover}
            title={work.title}
            caption={false}
            draggable={false}
            class="rounded-lg" />
        {/each}
      </div>
      <div
        class="dark-room pointer-events-none absolute inset-0"
        aria-hidden="true">
      </div>
      <SeasonDecor slot="wall" />

      <div class="relative mx-auto max-w-6xl px-5">
        <div class="max-w-2xl pt-64 pb-12 lg:max-w-1/2 lg:pt-44 lg:pb-26">
          {#if appConfig.welcomeMessage}
            <p
              class="border-accent mb-8 max-w-md border-l-2 pl-3 wrap-anywhere whitespace-pre-line">
              {appConfig.welcomeMessage}
            </p>
          {/if}
          <h1
            class="font-display text-[clamp(2.5rem,5vw,4rem)] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance">
            <!-- What search engines read first: what the product is. -->
            <span class="sr-only">{m.landing_hero_title_prefix()}</span>
            {m.landing_hero_title()}
          </h1>
          <p class="text-soft mt-6 max-w-lg text-base md:text-xl">
            {m.landing_hero_body()}
          </p>
          <div class="mt-8 flex flex-wrap gap-3">
            {@render primaryCta(
              m.landing_comparator_cta(),
              "cta-hero-register",
            )}
            <a href="#import" class="btn btn-ghost btn-lg">
              {m.landing_hero_import()}
            </a>
          </div>
          {#if !auth.isLoggedIn}
            <p class="text-dim mt-4 text-sm">
              {m.landing_hero_reassurance()}
            </p>
          {/if}
        </div>
      </div>
    </section>

    <LandingDemo />
    <LandingImport cta={importCta} {hosted} />
    <LandingDomains {hosted} />

    {#if hosted}
      <section
        id="open"
        aria-labelledby="open-title"
        class="bg-surface scroll-mt-4">
        <div
          class="mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-5 py-16 md:py-20 lg:grid-cols-[5fr_6fr]">
          <div>
            <h2
              id="open-title"
              class="font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
              {m.landing_open_title()}
            </h2>
            <p class="text-soft mt-4 max-w-md">{m.landing_open_body()}</p>
          </div>
          <dl class="grid gap-5">
            {#each PROMISES as promise (promise.name)}
              <div>
                <dt class="font-bold">{promise.name()}</dt>
                <dd class="text-soft mt-1">
                  {promise.what()}
                  {#if promise.link}
                    <a
                      href={promise.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-umami-event={promise.event}
                      class="link-accent whitespace-nowrap">
                      {promise.link()}
                    </a>
                  {/if}
                </dd>
              </div>
            {/each}
          </dl>
        </div>
      </section>
    {/if}

    <section aria-labelledby="mobile-title">
      <div
        class="mx-auto grid max-w-6xl gap-x-16 gap-y-10 px-5 py-16 md:py-22 lg:grid-cols-[5fr_6fr]">
        <div>
          <h2
            id="mobile-title"
            class="font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
            {m.landing_mobile_title()}
          </h2>
          <p class="text-soft mt-4 max-w-md">{m.landing_mobile_body()}</p>
          <div class="mt-6 flex flex-wrap gap-3">
            <a
              href={ANDROID_APK_URL}
              data-umami-event="cta-mobile-android"
              class="btn btn-ghost">
              <Icon name="download" class="h-4.5 w-4.5" />
              {m.landing_mobile_android_cta()}
            </a>
            <a
              href={`${DOCS_URL}/guide/install/`}
              target="_blank"
              rel="noopener noreferrer"
              data-umami-event="cta-mobile-webapp"
              class="btn btn-ghost">
              {m.landing_mobile_webapp_cta()}
            </a>
          </div>
          <p class="text-dim mt-5 max-w-md text-sm">
            {m.landing_mobile_note_lead()}
            <a
              href={`${DOCS_URL}/guide/android-app/`}
              target="_blank"
              rel="noopener noreferrer"
              class="link-accent">
              {m.landing_mobile_note_link()}
            </a>.
          </p>
        </div>

        <ul class="grid content-start gap-x-10 gap-y-7 sm:grid-cols-2">
          {#each MOBILE_FEATURES as feature (feature.icon)}
            <li>
              <p class="flex items-center gap-2 font-bold">
                <Icon name={feature.icon} class="text-dim h-4.5 w-4.5" />
                {feature.name()}
              </p>
              <p class="text-soft mt-1.5 text-sm">{feature.what()}</p>
            </li>
          {/each}
        </ul>
      </div>
    </section>

    {#if hosted}
      <section aria-labelledby="faq-title" class="bg-surface">
        <div
          class="mx-auto grid max-w-6xl gap-x-16 gap-y-6 px-5 py-16 md:py-20 lg:grid-cols-[5fr_6fr]">
          <h2
            id="faq-title"
            class="font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
            {m.landing_faq_title()}
          </h2>
          <div class="-mx-3 grid gap-1">
            {#each QUESTIONS as item (item.id)}
              {@const open = openFaq === item.id}
              <div>
                <h3>
                  <button
                    type="button"
                    id="faq-q-{item.id}"
                    aria-expanded={open}
                    aria-controls="faq-a-{item.id}"
                    onclick={() => (openFaq = open ? null : item.id)}
                    class="hover:bg-hover flex min-h-12 w-full items-center justify-between gap-4 rounded-[10px] px-3 py-2.5 text-left font-bold transition-colors duration-150">
                    {item.question()}
                    <Icon
                      name="plus"
                      class="text-dim h-4.5 w-4.5 shrink-0 transition-transform duration-200 {open
                        ? 'rotate-45'
                        : ''}" />
                  </button>
                </h3>
                <div
                  id="faq-a-{item.id}"
                  role="region"
                  aria-labelledby="faq-q-{item.id}">
                  {#if open}
                    <div
                      transition:slide={{
                        duration: prefersReducedMotion() ? 0 : 200,
                      }}>
                      <p class="text-soft max-w-xl px-3 pt-1 pb-4">
                        {item.answer()}
                      </p>
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="final-title"
        class="mx-auto max-w-6xl px-5 py-20 text-center md:py-26">
        <h2
          id="final-title"
          class="font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
          {m.landing_final_title()}
        </h2>
        <p class="text-soft mt-4">{m.landing_final_body()}</p>
        <div class="mt-8 flex justify-center">
          {@render primaryCta(m.landing_comparator_cta(), "cta-final-register")}
        </div>
      </section>
    {/if}
  </main>

  <LandingFooter />
</div>

<style>
  /* The wall is dim everywhere but under the projector; the scrims keep the
     text on a near-solid ground wherever the beam goes. */
  .dark-room {
    background:
      linear-gradient(0deg, var(--bg), transparent 26%),
      linear-gradient(
        90deg,
        var(--bg),
        color-mix(in srgb, var(--bg) 94%, transparent) 38%,
        transparent 66%
      ),
      radial-gradient(
        circle 330px at var(--beam-x, 66%) var(--beam-y, 34%),
        transparent 30%,
        color-mix(in srgb, var(--bg) 90%, transparent)
      );
  }

  @media (width < 64rem) {
    .dark-room {
      background:
        linear-gradient(
          180deg,
          color-mix(in srgb, var(--bg) 88%, transparent) 4rem,
          transparent 8rem
        ),
        linear-gradient(
          0deg,
          var(--bg) 60%,
          color-mix(in srgb, var(--bg) 25%, transparent) 82%
        );
    }
  }

  .nav-link {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
    padding-inline: 0.875rem;
    border-radius: 10px;
    color: var(--soft);
    font-weight: 600;
    transition:
      background-color 0.15s,
      color 0.15s;
  }

  .nav-link:hover {
    background: var(--hover);
    color: var(--fg);
  }
</style>
