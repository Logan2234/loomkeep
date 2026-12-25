<script lang="ts">
  // The inside of a quote: in a reply's bubble and above the composer.
  import type { MessageQuoteDto } from "#lib/api/generated/contracts.js";
  import { chatPreview } from "#lib/chat/chat-markdown.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Poster from "#lib/work/Poster.svelte";

  let { quote, label }: { quote: MessageQuoteDto; label: string } = $props();

  const excerpt = $derived(
    quote.deleted
      ? m.chat_message_deleted()
      : quote.spoiler
        ? m.chat_quote_spoiler()
        : quote.text
          ? chatPreview(quote.text)
          : (quote.title ??
            (quote.attachment === "review"
              ? m.chat_quote_review()
              : quote.attachment === "list"
                ? m.chat_quote_list()
                : quote.attachment === "saga"
                  ? m.chat_quote_saga()
                  : m.chat_quote_message())),
  );
</script>

<span class="min-w-0 flex-1">
  <span class="text-accent v2:text-sm block truncate text-xs font-bold">
    {label}
  </span>
  <span
    class="text-dim v2:text-sm v2:text-soft line-clamp-2 text-xs [overflow-wrap:anywhere]
      {quote.deleted ? 'italic' : ''}">
    {#if quote.spoiler}
      <Icon name="eye-off" class="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
    {:else if quote.attachment === "poll" && !quote.text}
      <Icon name="stats" class="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
    {/if}
    {excerpt}
  </span>
</span>
{#if quote.imageUrl}
  <span class="w-7 shrink-0 overflow-hidden rounded-sm">
    <Poster
      src={quote.imageUrl}
      title={quote.title ?? ""}
      alt=""
      caption={false} />
  </span>
{/if}
