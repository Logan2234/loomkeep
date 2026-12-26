<script lang="ts">
  import { isExternalAnnouncementHref } from "@loomkeep/shared/rules";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { formatDateTime } from "#lib/ui/format.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { customText, type NewsBanner } from "#lib/shell/news-banner.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import Icon from "../ui/Icon.svelte";

  // The strip itself: the announcement in the reader's language, with its
  // button and close. NewsBanner decides whether to show it; Admin ›
  // Communications previews a draft with it.
  let {
    banner,
    inApp = false,
    onDismiss,
  }: {
    banner: NewsBanner;
    inApp?: boolean;
    onDismiss?: () => void;
  } = $props();

  // In the reader's own time zone: the account's once signed in, the
  // device's otherwise. A time zone Intl doesn't know falls back to the
  // device's rather than breaking the banner.
  function inZone(iso: string, options: Intl.DateTimeFormatOptions): string {
    const timeZone = auth.user?.timezone || undefined;

    try {
      return formatDateTime(iso, { ...options, timeZone });
    } catch {
      return formatDateTime(iso, options);
    }
  }

  const text = $derived.by(() => {
    switch (banner.template) {
      case "maintenance_scheduled": {
        const { maintenanceStart: start, maintenanceEnd: end } = banner;
        if (!start || !end) return "";
        const day = (iso: string) => inZone(iso, { dateStyle: "full" });

        if (day(start) === day(end)) {
          const time = (iso: string) => inZone(iso, { timeStyle: "short" });
          return m.news_banner_maintenance_same_day({
            date: day(start),
            start: time(start),
            end: time(end),
          });
        }

        const moment = (iso: string) =>
          inZone(iso, { dateStyle: "full", timeStyle: "short" });
        return m.news_banner_maintenance_range({
          start: moment(start),
          end: moment(end),
        });
      }
      case "degraded_service":
        return m.news_banner_degraded_service();
      case "work_in_progress":
        return m.news_banner_work_in_progress();
      case "custom":
        return customText(banner.texts, getLocale());
    }
  });

  const warning = $derived(banner.severity === "warning");
</script>

<div
  role="status"
  class="v2:border-b-0 v2:bg-surface border-b text-sm {warning
    ? 'border-warning/50 bg-warning/15'
    : 'border-accent/25 bg-accent/10'}">
  <!-- Lined up with the page under it. In the app, the notification bell is
       pinned to the top-right corner of the V1: the close button stays out
       from under it. A phone has the bell at the edge. -->
  <div
    class="flex items-start gap-3 px-5 py-3 md:px-8 {inApp
      ? layout.compact
        ? ''
        : 'v2:md:pr-8 md:pr-20'
      : 'mx-auto max-w-6xl'}">
    <Icon
      name={warning ? "warning" : "info"}
      class="mt-px h-5 w-5 shrink-0 {warning
        ? 'text-warning'
        : 'text-accent'}" />
    <p class="text-fg min-w-0 flex-1 leading-snug text-pretty">
      <span class="sr-only">
        {warning ? m.news_banner_label_warning() : m.news_banner_label_info()}
      </span>
      {text}
      {#if banner.href}
        {@const external = isExternalAnnouncementHref(banner.href)}
        <!-- Follows the sentence; on a phone, under it, where a thumb has room. -->
        <a
          class="link-accent relative items-center gap-1 font-semibold whitespace-nowrap after:absolute after:-inset-x-2 after:-inset-y-2.5 {layout.compact
            ? 'mt-1.5 flex w-fit'
            : 'ml-1.5 inline-flex'}"
          href={banner.href}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}>
          {m.common_learn_more()}
          <Icon name="chevron-right" class="h-3.5 w-3.5" />
        </a>
      {/if}
    </p>
    {#if banner.dismissible}
      <button
        type="button"
        class="btn-icon -my-2 -mr-2 shrink-0"
        aria-label={m.common_close()}
        title={m.common_close()}
        onclick={onDismiss}>
        <Icon name="x" class="h-4 w-4" />
      </button>
    {/if}
  </div>
</div>
