<script lang="ts">
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { NewsletterSendDto } from "#lib/api/generated/contracts.js";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import {
    getAdminAccountsStats,
    getAdminNewsletterSends,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { CHANGELOG_URL } from "#lib/constants/external-links.js";
  import {
    DATETIME_NUMERIC_OPTIONS,
    formatDateTime,
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import OverviewFigure from "../OverviewFigure.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import AdminFilterBar from "../AdminFilterBar.svelte";
  import { filterNewsletterSends } from "./newsletter-filters";
  import NewsletterPreviewModal from "./NewsletterPreviewModal.svelte";

  let previewed = $state<NewsletterSendDto | null>(null);

  const sendsQuery = createApiQuery(() => ({
    key: keys.admin.newsletterSends(),
    fetch: getAdminNewsletterSends,
  }));
  const subscribersQuery = createApiQuery(() => ({
    key: keys.admin.accountsStats(),
    fetch: getAdminAccountsStats,
  }));
  const query = $derived(page.url.searchParams.get("q") ?? "");
  const sends = $derived(filterNewsletterSends(sendsQuery.data ?? [], query));
  const v2 = isUiV2();
  const last = $derived(sendsQuery.data?.[0]);
  const recipientsInAll = $derived(
    (sendsQuery.data ?? []).reduce((sum, send) => sum + send.recipientCount, 0),
  );

  function search(value: string) {
    void goto(withSearchParams(page.url, { q: value || null }), {
      replace: true,
      reset: false,
    });
  }

  const recipients = (count: number) =>
    count === 1
      ? m.admin_recipient_count_one({ count })
      : m.admin_recipient_count_many({ count: formatNumber(count) });

  const troubled = (send: NewsletterSendDto) =>
    send.failedCount > 0 || send.interrupted;
</script>

{#snippet template()}
  <a
    class="btn btn-ghost"
    href="/app/admin/communications?tab=email&template=newsletter">
    <Icon name="eye" class="h-4 w-4" />
    {m.admin_newsletter_template()}
  </a>
{/snippet}

{#snippet troubles(send: NewsletterSendDto)}
  {#if send.failedCount > 0}
    <span class="text-danger block">
      {m.admin_newsletter_failed_count({ count: send.failedCount })}
    </span>
  {/if}
  {#if send.interrupted}
    <span class="text-danger block">{m.admin_newsletter_interrupted()}</span>
  {/if}
{/snippet}

<PageHeader
  icon="send"
  title={m.common_newsletter()}
  subtitle={v2 ? m.admin_newsletter_help() : undefined}
  back="/app/admin"
  actions={v2 ? template : undefined} />

{#if v2}
  {#if subscribersQuery.error}
    <QueryErrorBanner
      message={subscribersQuery.error}
      queryKey={keys.admin.accountsStats()} />
  {/if}
  <div class="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
    {#if subscribersQuery.data}
      <OverviewFigure
        compact
        href="/app/admin/users?newsletter=yes"
        value={formatNumber(subscribersQuery.data.health.withNewsletter)}
        label={m.admin_newsletter_figure_subscribers()} />
    {:else if subscribersQuery.loading}
      <div class="skeleton h-24 rounded-[14px]"></div>
    {/if}
    {#if last}
      <OverviewFigure
        compact
        value={formatNumber(sendsQuery.data?.length ?? 0)}
        label={m.admin_sends()}
        hint={m.admin_newsletter_figure_total({
          count: formatNumber(recipientsInAll),
        })} />
      <div class="max-lg:col-span-2">
        <OverviewFigure
          compact
          value={formatDate(last.sentAt, DATE_MEDIUM_OPTIONS)}
          label={m.admin_newsletter_figure_last()}
          hint={last.title} />
      </div>
    {/if}
  </div>
  {#if last}
    <div class="relative mb-3">
      <Icon
        name="search"
        class="text-dim pointer-events-none absolute inset-y-0 left-3.5 my-auto h-4.5 w-4.5" />
      <input
        type="search"
        value={query}
        enterkeyhint="search"
        aria-label={m.admin_newsletter_search()}
        placeholder={m.admin_newsletter_search()}
        class="input bg-hover w-full border-transparent pl-10.5"
        oninput={(event) => search(event.currentTarget.value)} />
    </div>
  {/if}
{:else}
  <div class="card mb-5 space-y-4 p-5">
    <p class="text-dim text-sm">{m.admin_newsletter_help()}</p>
    <div class="flex flex-wrap items-center gap-3">
      <a class="btn btn-ghost" href="/app/admin/users?newsletter=yes">
        {subscribersQuery.loading
          ? m.common_loading()
          : subscribersQuery.data
            ? m.admin_newsletter_subscribers({
                count: formatNumber(
                  subscribersQuery.data.health.withNewsletter,
                ),
              })
            : m.common_unavailable()}
      </a>
      <a
        class="btn btn-ghost"
        href="/app/admin/communications?tab=email&template=newsletter">
        {m.admin_newsletter_template()}
      </a>
    </div>
    {#if subscribersQuery.error}<QueryErrorBanner
        message={subscribersQuery.error}
        queryKey={keys.admin.accountsStats()} />{/if}
  </div>
  <AdminFilterBar
    count={sends.length}
    loading={sendsQuery.loading}
    error={!!sendsQuery.error}
    onReset={() => search("")}>
    <input
      type="search"
      value={query}
      enterkeyhint="search"
      aria-label={m.common_search()}
      placeholder={m.common_search()}
      class="input min-w-0 flex-1"
      oninput={(event) => search(event.currentTarget.value)} />
  </AdminFilterBar>
{/if}

<section
  class="card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 p-5 md:p-6">
  <h2 class="font-display v2:sr-only mb-3 text-lg font-bold">
    {m.admin_sends()}
  </h2>
  {#if sendsQuery.error}<QueryErrorBanner
      message={sendsQuery.error}
      queryKey={keys.admin.newsletterSends()} />
  {:else if sendsQuery.loading}<div
      aria-label={m.common_loading()}
      class="space-y-2">
      {#each { length: 3 } as _, i (i)}<div class="skeleton h-14 rounded-lg">
        </div>{/each}
    </div>
  {:else if sends.length}
    <ul class="data-list divide-border divide-y">
      {#each sends as send (send.id)}
        {#if v2}
          <li class="flex items-center gap-2">
            <button
              type="button"
              class="hover:bg-surface-2 -mx-2.5 grid min-h-16 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 rounded-[10px] px-2.5 py-2 text-left transition-colors md:grid-cols-[auto_minmax(0,1fr)_12rem_10rem]"
              onclick={() => (previewed = send)}>
              <span
                class="h-2.5 w-2.5 rounded-full {troubled(send)
                  ? 'bg-danger'
                  : 'bg-success'}">
              </span>
              <span class="min-w-0">
                <span class="block font-semibold wrap-break-word">
                  {send.title}
                </span>
                <span class="text-soft block text-sm md:hidden">
                  {m.admin_newsletter_sent_line({
                    date: formatDateTime(send.sentAt),
                    recipients: recipients(send.recipientCount),
                  })}
                  {@render troubles(send)}
                </span>
              </span>
              <span class="text-soft text-[0.95rem] max-md:hidden">
                {recipients(send.recipientCount)}
                {@render troubles(send)}
              </span>
              <span class="text-soft text-[0.95rem] max-md:hidden">
                {formatDateTime(send.sentAt)}
              </span>
              <span class="sr-only">{m.admin_newsletter_preview_open()}</span>
            </button>
            <a
              class="btn-icon shrink-0"
              href={`${CHANGELOG_URL}/${encodeURIComponent(send.quackbackChangelogId)}`}
              title={m.admin_changelog_open()}
              aria-label="{m.admin_changelog_open()}, {send.title}"
              target="_blank"
              rel="noopener noreferrer">
              <Icon name="external" class="h-4.5 w-4.5" />
            </a>
          </li>
        {:else}
          <li class="flex flex-wrap items-center justify-between gap-3 py-3">
            <button
              type="button"
              class="hover:bg-surface-2 -mx-2 min-w-0 flex-1 rounded-lg px-2 py-1 text-left transition-colors"
              onclick={() => (previewed = send)}>
              <span
                class="text-fg v2:text-base block text-sm font-semibold wrap-break-word">
                {send.title}
              </span>
              <span class="timecode v2:text-sm mt-1 block text-xs">
                {formatDateTime(send.sentAt, DATETIME_NUMERIC_OPTIONS)} · {send.recipientCount ===
                1
                  ? m.admin_recipient_count_one({ count: send.recipientCount })
                  : m.admin_recipient_count_many({
                      count: send.recipientCount,
                    })}
                {#if send.failedCount > 0}
                  · {m.admin_newsletter_failed_count({
                    count: send.failedCount,
                  })}
                {/if}
                {#if send.interrupted}
                  · <span class="text-danger">
                    {m.admin_newsletter_interrupted()}
                  </span>
                {/if}
              </span>
              <span class="sr-only">— {m.admin_newsletter_preview_open()}</span>
            </button>
            <a
              class="btn btn-ghost btn-sm"
              href={`${CHANGELOG_URL}/${encodeURIComponent(send.quackbackChangelogId)}`}
              target="_blank"
              rel="noopener noreferrer">
              {m.admin_changelog_open()}<span class="sr-only">
                — {send.title}
              </span>
            </a>
          </li>
        {/if}
      {/each}
    </ul>
  {:else}<EmptyState>
      <p>
        {query ? m.admin_no_matches() : m.admin_newsletter_empty()}
      </p>
      {#if query}<button class="btn btn-ghost mt-3" onclick={() => search("")}>
          {m.admin_filters_reset()}
        </button>{:else}<a
          class="btn btn-ghost mt-3"
          href={CHANGELOG_URL}
          target="_blank"
          rel="noopener noreferrer">
          {m.admin_changelog_open()}
        </a>{/if}
    </EmptyState>{/if}
</section>

{#if previewed}
  <NewsletterPreviewModal send={previewed} onclose={() => (previewed = null)} />
{/if}
