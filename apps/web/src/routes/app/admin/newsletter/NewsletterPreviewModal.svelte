<script lang="ts">
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type { NewsletterSendDto } from "#lib/api/generated/contracts.js";
  import { getAdminNewsletterPreview } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { CHANGELOG_URL } from "#lib/constants/external-links.js";
  import { DATETIME_LONG_OPTIONS, formatDateTime } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";

  let { send, onclose }: { send: NewsletterSendDto; onclose: () => void } =
    $props();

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
  eyebrow={undefined}
  description={m.admin_newsletter_sent_line({
    date: formatDateTime(send.sentAt, DATETIME_LONG_OPTIONS),
    recipients,
  })}
  wide
  {onclose}>
  <div class="flex flex-col gap-3">
    {#if previewQuery.error}
      <QueryErrorBanner
        message={previewQuery.error}
        queryKey={keys.admin.newsletterPreview(send.id, locale)} />
    {:else if previewQuery.data}
      <div
        class="border-border bg-surface-2 overflow-hidden rounded-[14px] border-0">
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
      class="flex flex-wrap items-center justify-between gap-5 md:flex-nowrap">
      <p class="text-soft text-sm">
        {m.admin_newsletter_preview_note()}
      </p>
      <a
        class="btn btn-ghost shrink-0"
        href={`${CHANGELOG_URL}/${encodeURIComponent(send.quackbackChangelogId)}`}
        target="_blank"
        rel="noopener noreferrer">
        <Icon name="external" class="h-4 w-4" />
        {m.admin_changelog_open()}
      </a>
    </div>
  </div>
</Modal>
