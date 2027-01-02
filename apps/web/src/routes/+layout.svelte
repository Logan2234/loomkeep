<script lang="ts">
  import { type LayoutProps } from "./$types";

  import { page } from "$app/state";
  import { afterNavigate, onNavigate } from "$app/navigation";
  import * as env from "$app/env/public";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import NavigationProgress from "#lib/shell/NavigationProgress.svelte";
  import { isAppPath } from "#lib/shell/news-banner.js";
  import NewsBanner from "#lib/shell/NewsBanner.svelte";
  import OpenInAppBanner from "#lib/shell/OpenInAppBanner.svelte";
  import Toast from "#lib/ui/Toast.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { chatBubble } from "#lib/shell/corner-launchers.svelte.js";
  import { mobileNav } from "#lib/shell/mobile-nav.svelte.js";
  import { navStyle } from "#lib/shell/nav-style.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { regionalLocale } from "@loomkeep/shared/catalog";
  import { queryClient } from "#lib/api/query-client.js";
  import { accessibility } from "#lib/ui/accessibility.svelte.js";
  import { theme } from "#lib/ui/theme.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    isNativeApp,
    releaseShellSplash,
    startAppShell,
    syncSystemBars,
  } from "#lib/native/app-shell.js";
  import { restorePushHere } from "#lib/notifications/push.js";
  import {
    isHomeScreenWidgetsAvailable,
    syncHomeScreenWidgets,
  } from "#lib/native/home-screen-widgets.js";
  import bricolageLatin from "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url";
  import hankenLatin from "@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url";
  import "@fontsource-variable/bricolage-grotesque/wght.css";
  import "@fontsource-variable/hanken-grotesk/wght.css";
  import "@fontsource/space-mono/400.css";
  import "@fontsource/space-mono/700.css";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import "../app.css";

  let { children }: LayoutProps = $props();

  $effect(() => {
    bootstrap.start();
  });

  $effect(() => {
    theme.init();
  });

  $effect(() => {
    accessibility.init();
  });

  $effect(() => {
    navStyle.init();
  });

  $effect(() => {
    mobileNav.init();
  });

  $effect(() => {
    chatBubble.init();
  });

  $effect(() => {
    layout.init();
  });

  $effect(() => (isNativeApp() ? startAppShell() : undefined));

  $effect(() => {
    if (bootstrap.ready) releaseShellSplash();
  });

  // app.css scrolls smoothly for in-page anchors, but SvelteKit's own scroll
  // after a page change (to the top, or back to the remembered position)
  // would glide visibly across the new page.
  onNavigate(({ from, to }) => {
    if (from?.url.pathname !== to?.url.pathname)
      document.documentElement.style.scrollBehavior = "auto";
  });
  afterNavigate(() => {
    document.documentElement.style.scrollBehavior = "";
  });

  $effect(() => {
    // The choice too: picking "system" can leave the mode as it was.
    void theme.choice;
    if (isNativeApp()) void syncSystemBars(theme.mode);
  });

  // A page with its own title and description returns them from its `load`.
  const ogTitle = $derived(
    page.data.meta?.title ??
      `${m.common_loomkeep()} — ${m.landing_meta_tagline()}`,
  );
  const ogDescription = $derived(
    page.data.meta?.description ?? m.landing_meta_description(),
  );

  const userId = $derived(auth.user?.id);
  $effect(() => {
    if (userId) void restorePushHere(userId).catch(() => undefined);
  });

  $effect(() => {
    const signedIn = auth.isLoggedIn;
    if (isHomeScreenWidgetsAvailable()) {
      void syncHomeScreenWidgets(signedIn).catch(() => undefined);
    }
  });
</script>

<svelte:head>
  <title>{page.data.meta?.title ?? m.common_loomkeep()}</title>
  {#if page.data.meta}
    <meta name="description" content={page.data.meta.description} />
  {/if}

  {#if env.PUBLIC_SEARCH_INDEXING !== "true"}
    <!-- Self-hosted instances stay out of search results unless their admin
         opts in; see robots.txt/+server.ts. -->
    <meta name="robots" content="noindex" />
  {/if}
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content={m.common_loomkeep()} />
  <!-- Without the query string: a campaign link (?utm_source=…) must not
       declare itself canonical and compete with the page. -->
  <meta property="og:url" content={page.url.origin + page.url.pathname} />
  <meta property="og:title" content={ogTitle} />
  <meta property="og:description" content={ogDescription} />
  <meta property="og:image" content="{page.url.origin}/og.jpg" />
  <meta property="og:image:width" content="1280" />
  <meta property="og:image:height" content="640" />
  <meta property="og:image:alt" content={m.landing_meta_description()} />
  <meta
    property="og:locale"
    content={regionalLocale(getLocale()).replace("-", "_")} />
  <meta name="twitter:card" content="summary_large_image" />

  <!-- Without these the browser only finds the fonts once the stylesheet is
       parsed, which delays the landing title (its largest element). Latin
       subsets only: the others load on demand, by unicode-range. Same URLs
       as the stylesheet's, since Vite emits each file once. -->
  {#each [bricolageLatin, hankenLatin] as font (font)}
    <link
      rel="preload"
      href={font}
      as="font"
      type="font/woff2"
      crossorigin="anonymous" />
  {/each}
  <link rel="preconnect" href={env.PUBLIC_API_URL} />
  <link rel="canonical" href={page.url.origin + page.url.pathname} />
</svelte:head>

<div
  aria-hidden="true"
  class="bg-bg pointer-events-none fixed inset-x-0 top-0 z-35 h-[env(safe-area-inset-top)]">
</div>

<NavigationProgress />

<OpenInAppBanner />

<QueryClientProvider client={queryClient}>
  {#if !isAppPath(page.url.pathname)}<NewsBanner />{/if}

  {@render children()}
</QueryClientProvider>

<Toast />
