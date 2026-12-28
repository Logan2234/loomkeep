<script lang="ts">
  // "Partager" on a work page, laid out like a phone's share sheet: friends
  // first (sent into their conversation), then the system share sheet, the
  // link and the QR code.
  import QrCode from "#lib/ui/QrCode.svelte";
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { recommendWork } from "#lib/api/chat.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import ChatFriendPicker from "#lib/chat/ChatFriendPicker.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { canShareLink, shareLink, workUrl } from "#lib/share/share.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { MESSAGE_TEXT_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import { slide } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";

  let {
    work,
    sendable = true,
    backdropUrl = null,
    onclose,
  }: {
    work: MessageWorkDto;
    /** False for an 18+ title: it never becomes a card in a conversation. */
    sendable?: boolean;
    /** The banner; a work without one shows its cover, blurred. */
    backdropUrl?: string | null;
    onclose: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const url = $derived(workUrl(work.href));
  const withFriends = $derived(appConfig.chatEnabled && sendable);
  let picked = $state<string[]>([]);
  let note = $state("");
  let copied = $state(false);
  let qrOpen = $state(false);

  const sendMut = createApiMutation(() => ({
    mutate: () =>
      recommendWork({
        work: work.href,
        usernames: picked,
        text: note.trim() || undefined,
      }),
    onSuccess: ({ sent }) => {
      toast.success(
        sent > 1
          ? m.chat_recommend_sent_many({ count: sent })
          : m.chat_recommend_sent_one(),
      );
      onclose();
    },
    invalidates: invalidate.chatConversations(),
    errorToast: true,
  }));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      toast.error(m.share_work_copy_failed());
    }
  }
</script>

{#snippet picture()}
  <div
    class="relative -mx-5 -mt-5 mb-1 h-36 overflow-hidden mask-b-from-35% md:rounded-t-2xl"
    aria-hidden="true">
    {#if backdropUrl}
      <img
        src={backdropUrl}
        alt=""
        class="h-full w-full object-cover object-[50%_25%]" />
    {:else if work.imageUrl}
      <img
        src={work.imageUrl}
        alt=""
        class="h-full w-full scale-125 object-cover blur-2xl" />
    {/if}
  </div>
{/snippet}

{#snippet tile(
  icon: "share" | "link" | "check" | "qr-code",
  label: string,
  hint: string,
  onclick: () => void,
  expanded?: boolean,
)}
  <button
    type="button"
    class="bg-surface-2 hover:bg-border flex min-w-0 flex-1 flex-col items-center rounded-xl px-2 pt-4 pb-3.5 text-center transition-[background-color,transform] duration-150 active:scale-[0.97]"
    aria-expanded={expanded}
    {onclick}>
    <Icon name={icon} class="mb-2 h-6 w-6" />
    <span class="text-sm font-semibold">{label}</span>
    <span class="text-dim text-xs">{hint}</span>
  </button>
{/snippet}

{#snippet stage()}
  <div class="flex flex-col gap-5">
    {#if withFriends}
      <section class="flex flex-col gap-2">
        <h4 class="text-dim text-sm font-semibold">
          {m.share_work_send_to()}
        </h4>
        <ChatFriendPicker bind:picked label={m.share_work_send_to()} />

        {#if picked.length > 0}
          <form
            transition:slide={{ duration: reduced ? 0 : 200 }}
            class="flex gap-2.5 pt-1"
            onsubmit={(e) => {
              e.preventDefault();
              sendMut.mutate();
            }}>
            <input
              bind:value={note}
              maxlength={MESSAGE_TEXT_MAX_LENGTH}
              class="input min-w-0 flex-1"
              aria-label={m.chat_recommend_note()}
              placeholder={m.share_work_add_note()} />
            <button
              type="submit"
              class="btn btn-primary shrink-0 px-5"
              disabled={sendMut.loading}>
              {picked.length > 1
                ? m.share_work_send_many({ count: picked.length })
                : m.common_send()}
            </button>
          </form>
        {/if}
      </section>
    {/if}

    <div>
      <div class="flex gap-2.5">
        {@render tile(
          copied ? "check" : "link",
          copied ? m.common_copied() : m.common_copy(),
          m.share_work_copy_what(),
          () => void copyLink(),
        )}
        {#if canShareLink()}
          {@render tile(
            "share",
            m.share_work_through(),
            m.share_work_through_what(),
            () => void shareLink({ title: work.title, url }),
          )}
        {/if}
        {@render tile(
          "qr-code",
          m.share_work_qr(),
          m.share_work_qr_what(),
          () => (qrOpen = !qrOpen),
          qrOpen,
        )}
      </div>
      {#if qrOpen}
        <div
          transition:slide={{ duration: reduced ? 0 : 200 }}
          class="flex justify-center pt-5">
          <QrCode text={url} class="h-46 w-46" />
        </div>
      {/if}
    </div>
  </div>
{/snippet}

<Modal
  title={m.share_work_title({ title: work.title })}
  banner={backdropUrl || work.imageUrl ? picture : undefined}
  {onclose}>
  {@render stage()}
</Modal>
