<script lang="ts">
  import { isExternalAnnouncementHref } from "@loomkeep/shared/rules";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { formatDateTime } from "#lib/ui/format.js";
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
  class="border-b text-sm {warning
    ? 'border-accent/40 bg-accent/10'
    : 'border-border bg-surface'}">
  <!-- In the app, the notification bell is pinned to the top-right corner:
       keep the close button out from under it. -->
  <div
    class="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 {inApp
      ? 'pr-16'
      : ''}">
    <!-- The label sits inside the sentence, so a long message wraps under
         it rather than leaving it stranded beside a tall block of text. -->
    <p class="text-fg min-w-0 flex-1 basis-64 leading-relaxed">
      <span
        class="mr-2 inline-block rounded-sm border px-1.5 py-0.5 align-[1px] font-mono text-[0.6rem] leading-none font-bold tracking-widest uppercase {warning
          ? 'border-accent/60 text-accent'
          : 'border-border text-dim'}">
        {warning ? m.news_banner_label_warning() : m.news_banner_label_info()}
      </span>{text}
    </p>
    {#if banner.href || banner.dismissible}
      <div class="ml-auto flex shrink-0 items-center gap-1">
        {#if banner.href}
          {@const external = isExternalAnnouncementHref(banner.href)}
          <a
            class="btn btn-ghost btn-sm"
            href={banner.href}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}>
            {m.common_learn_more()}
            <Icon name="chevron-right" class="h-3.5 w-3.5" />
          </a>
        {/if}
        {#if banner.dismissible}
          <button
            type="button"
            class="btn-icon"
            aria-label={m.common_close()}
            title={m.common_close()}
            onclick={onDismiss}>
            <Icon name="x" class="h-4 w-4" />
          </button>
        {/if}
      </div>
    {/if}
  </div>
</div>
