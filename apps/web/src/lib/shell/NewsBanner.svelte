<script lang="ts">
  import { foldAway } from "#lib/ui/entrances.js";
  import {
    STORAGE_KEYS,
    LEGACY_STORAGE_KEYS,
  } from "#lib/constants/storage-keys.js";

  // The site-wide announcement strip (see #lib/shell/news-banner). Above the
  // page: the root layout mounts it on public pages, and each layout of the
  // app at the top of its content, so it never covers the navigation.
  import { page } from "$app/state";
  import { getAnnouncement } from "#lib/api/client.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import {
    isAppPath,
    isNewsBannerLive,
    newsBannerFitsPage,
  } from "#lib/shell/news-banner.js";
  import NewsBannerStrip from "#lib/shell/NewsBannerStrip.svelte";
  import { readStorage, writeStorage } from "#lib/ui/local-storage.js";

  /** How often an open page asks whether the announcement changed. */
  const ANNOUNCEMENT_REFRESH_SECONDS = 120;

  const DISMISSED_KEY = STORAGE_KEYS.dismissedNews;

  let dismissedId = $state(
    readStorage(DISMISSED_KEY, LEGACY_STORAGE_KEYS.dismissedNews),
  );

  function dismiss(id: string) {
    dismissedId = id;
    writeStorage(DISMISSED_KEY, id);
  }

  // An announcement written while a page is open shows up within a couple of
  // minutes, and when the tab comes back to the front.
  const query = createApiQuery(() => ({
    key: keys.announcement(),
    fetch: getAnnouncement,
    refetchInterval: ANNOUNCEMENT_REFRESH_SECONDS * 1000,
  }));

  // The clock does the same for the announcement's own start and end dates,
  // so it appears and goes away without waiting for the next fetch.
  let now = $state(new Date());
  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(timer);
  });

  const announcement = $derived(query.data?.announcement ?? null);
  const inApp = $derived(isAppPath(page.url.pathname));
  const shown = $derived(
    announcement &&
      isNewsBannerLive(announcement, now) &&
      newsBannerFitsPage(announcement, page.url.pathname) &&
      !(announcement.dismissible && announcement.updatedAt === dismissedId)
      ? announcement
      : null,
  );
</script>

{#if shown}
  <div out:foldAway>
    <NewsBannerStrip
      banner={shown}
      {inApp}
      onDismiss={() => dismiss(shown.updatedAt)} />
  </div>
{/if}
