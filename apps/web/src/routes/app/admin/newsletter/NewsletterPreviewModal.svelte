<script lang="ts">
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { NewsletterSendDto } from "#lib/api/generated/contracts.js";
  import { getAdminNewsletterPreview } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { CHANGELOG_URL } from "#lib/constants/external-links.js";
  import {
    DATETIME_LONG_OPTIONS,
    DATETIME_NUMERIC_OPTIONS,
    formatDateTime,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";

  let { send, onclose }: { send: NewsletterSendDto; onclose: () => void } =
    $props();

  const v2 = isUiV2();
  const recipients = $derived(
    send.recipientCount === 1
      ? m.admin_recipient_count_one({ count: send.recipientCount })
      : m.admin_recipient_count_many({ count: send.recipientCount }),
  );

  const locale = getLocale();
  const previewQuery = createApiQuery(() => ({
    key: keys.admin.newsletterPreview(send.id, locale),
    fetch: () => getAdminNewsletterPreview(send.id, locale),
  }));
</script>

<Modal
  title={send.title}
  eyebrow={v2
    ? undefined
    : `${formatDateTime(send.sentAt, DATETIME_NUMERIC_OPTIONS)} · ${recipients}`}
  description={v2
    ? m.admin_newsletter_sent_line({
        date: formatDateTime(send.sentAt, DATETIME_LONG_OPTIONS),
        recipients,
      })
    : undefined}
  wide
  {onclose}>
  <div class="flex flex-col gap-3">
    {#if previewQuery.error}
      <QueryErrorBanner
        message={previewQuery.error}
        queryKey={keys.admin.newsletterPreview(send.id, locale)} />
    {:else if previewQuery.data}
      <div
        class="border-border bg-surface-2 v2:rounded-[14px] v2:border-0 overflow-hidden rounded-xl border">
        <iframe
          title={m.admin_newsletter_preview_title({ title: send.title })}
          sandbox=""
          srcdoc={previewQuery.data.html}
          class="block h-130 w-full border-0 bg-white"></iframe>
      </div>
    {:else}
      <div class="skeleton h-130 rounded-xl" aria-label={m.common_loading()}>
      </div>
    {/if}
    <div
      class="v2:md:flex-nowrap v2:gap-5 flex flex-wrap items-center justify-between gap-2">
      <p class="text-dim v2:text-soft v2:text-sm text-xs">
        {m.admin_newsletter_preview_note()}
      </p>
      <a
        class={v2
          ? "btn btn-ghost shrink-0"
          : "link-accent text-sm font-semibold"}
        href={`${CHANGELOG_URL}/${encodeURIComponent(send.quackbackChangelogId)}`}
        target="_blank"
        rel="noopener noreferrer">
        {#if v2}<Icon name="external" class="h-4 w-4" />{/if}
        {m.admin_changelog_open()}
      </a>
    </div>
  </div>
</Modal>
