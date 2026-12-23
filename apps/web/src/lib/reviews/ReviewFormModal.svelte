<script lang="ts">
  import type { ReviewDto } from "#lib/api/generated/contracts.js";
  import {
    deleteReview,
    getReviewRevisions,
    upsertReview,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRating,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    clearReviewDraft,
    readReviewDraft,
    writeReviewDraft,
  } from "#lib/reviews/review-draft.js";
  import {
    type WorkTargetType,
    type ReviewVisibility,
  } from "@loomkeep/shared/enums";
  import { REVIEW_TEXT_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import { onDestroy, untrack } from "svelte";
  import { slide } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";
  import { prefersReducedMotion } from "../ui/motion.js";
  import Poster from "../work/Poster.svelte";
  import RatingSlider from "./RatingSlider.svelte";
  import RatingWave from "./RatingWave.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import Switch from "../ui/Switch.svelte";

  // Shared "add/edit a review" modal — used by /reviews (bulk management),
  // the per-work review section and the hero rating badge on detail pages,
  // so all stay in lockstep.
  let {
    title,
    meta,
    imageUrl,
    targetType,
    targetId,
    review = null,
    defaultVisibility = "FRIENDS",
    onClose,
    onSaved,
    onDeleted,
    onRestored,
  }: {
    /** Modal heading — the work's title. */
    title: string;
    /** Timecode line above the title ("FILM · 2024", "S01E04"…). */
    meta?: string;
    /** Poster/cover thumbnail; omitted = no thumbnail. */
    imageUrl?: string | null;
    targetType: WorkTargetType;
    targetId: string;
    /** The existing review to edit, or null/undefined to create one. */
    review?: {
      rating: number;
      text: string | null;
      visibility: ReviewVisibility;
      spoilerTag?: boolean;
    } | null;
    /** Seeds the audience for a brand-new review. */
    defaultVisibility?: ReviewVisibility;
    onClose: () => void;
    onSaved: (review: ReviewDto) => void;
    /** Hides the review: it is deleted once the undo toast leaves. */
    onDeleted?: (target: ReviewTarget) => void;
    /** Shows it again, on "Undo" or when the deletion fails. */
    onRestored?: (target: ReviewTarget) => void;
  } = $props();

  type ReviewTarget = { targetType: WorkTargetType; targetId: string };

  const NEAR_LIMIT = REVIEW_TEXT_MAX_LENGTH - 200;
  const DRAFT_TEXT_DELAY_MS = 400;

  // The modal is mounted per opening, so the form is seeded once from the
  // props: a background refetch of the review mid-edit must not overwrite
  // what the user is typing or choosing.
  const initial = untrack(() => {
    const saved = {
      rating: review?.rating ?? null,
      text: review?.text ?? "",
      spoilerTag: review?.spoilerTag ?? false,
    };
    const stored = auth.user
      ? readReviewDraft(auth.user.id, targetType, targetId)
      : null;
    const restored =
      stored !== null &&
      (stored.rating !== saved.rating ||
        stored.text !== saved.text ||
        stored.spoilerTag !== saved.spoilerTag);
    return {
      ...(restored && stored ? stored : saved),
      visibility: review?.visibility ?? defaultVisibility,
      restored,
      targetType,
      targetId,
    };
  });

  let formRating = $state<number | null>(initial.rating);
  let formText = $state(initial.text);
  let formSpoiler = $state(initial.spoilerTag);
  let formVisibility = $state<ReviewVisibility>(initial.visibility);
  let showRevisions = $state(false);
  const reduced = prefersReducedMotion();

  let pendingTextSave: ReturnType<typeof setTimeout> | null = null;

  function persistDraft() {
    cancelPendingTextSave();
    if (!auth.user) return;
    writeReviewDraft(auth.user.id, initial.targetType, initial.targetId, {
      rating: formRating,
      text: formText,
      spoilerTag: formSpoiler,
    });
  }

  function cancelPendingTextSave() {
    if (pendingTextSave === null) return;
    clearTimeout(pendingTextSave);
    pendingTextSave = null;
  }

  // Typing writes on a short pause rather than on every keystroke; an
  // accidental close in between still keeps the latest text.
  function setText(value: string) {
    formText = value;
    cancelPendingTextSave();
    pendingTextSave = setTimeout(persistDraft, DRAFT_TEXT_DELAY_MS);
  }

  function discardDraft() {
    cancelPendingTextSave();
    if (auth.user) {
      clearReviewDraft(auth.user.id, initial.targetType, initial.targetId);
    }
  }

  onDestroy(() => {
    if (pendingTextSave !== null) persistDraft();
  });

  function setRating(value: number | null) {
    formRating = value;
    persistDraft();
  }

  function setSpoiler(value: boolean) {
    formSpoiler = value;
    persistDraft();
  }

  // An explicit Cancel discards the draft; the close cross, backdrop and
  // swipe keep it — those are the accidental closes drafts exist for.
  function cancel() {
    discardDraft();
    onClose();
  }

  const revisionsQuery = createApiQuery(() => ({
    key: keys.reviews.revisions(targetType, targetId),
    fetch: () => getReviewRevisions(targetType, targetId),
    enabled: !!review,
  }));
  const revisions = $derived(revisionsQuery.data ?? []);

  const saveMut = createApiMutation(() => ({
    mutate: () =>
      upsertReview(targetType, targetId, {
        rating: formRating!,
        text: formText.trim() || null,
        visibility: formVisibility,
        spoilerTag: formSpoiler,
      }),
    invalidates: invalidate.reviewSummary(targetType, targetId),
    onSuccess: (updated) => {
      discardDraft();
      onSaved(updated);
      onClose();
    },
  }));

  function save() {
    if (formRating === null || saveMut.loading) return;
    saveMut.mutate();
  }

  // Outlives the modal, closed as soon as the deletion is asked for.
  const deleteMut = createApiMutation(() => ({
    mutate: (target: ReviewTarget) =>
      deleteReview(target.targetType, target.targetId),
    onError: (_err: unknown, target: ReviewTarget) => onRestored?.(target),
    // A library row shows its rating, which goes with the review.
    invalidates: invalidate.all(
      invalidate.myReviews(),
      invalidate.library(),
      invalidate.reviewSummary(targetType, targetId),
    ),
    errorToast: true,
  }));

  function doDelete() {
    const target = { targetType, targetId };
    deferUndoable({
      message: m.reviews_deleted_toast(),
      hide: () => {
        discardDraft();
        onDeleted?.(target);
        onClose();
      },
      restore: () => onRestored?.(target),
      commit: () => deleteMut.mutate(target),
    });
  }

  const busy = $derived(saveMut.loading);
  const error = $derived(saveMut.error);
</script>

<Modal
  {title}
  eyebrow={isUiV2() ? m.reviews_yours_title() : meta}
  onclose={onClose}>
  {#snippet leading()}
    {#if imageUrl !== undefined}
      <div
        class="w-10 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
        <Poster src={imageUrl} {title} alt="" />
      </div>
    {/if}
  {/snippet}

  <div class="flex flex-col gap-4.5">
    {#if isUiV2()}
      <RatingWave value={formRating} onChange={setRating} />
    {:else}
      <RatingSlider value={formRating} onChange={setRating} />
    {/if}

    <div>
      <label
        for="review-text"
        class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case mb-1.5 block tracking-[0.18em] uppercase">
        {m.reviews_optional_text()}
      </label>
      <textarea
        id="review-text"
        name="text"
        class="input min-h-27.5 resize-y leading-normal"
        rows="4"
        placeholder={m.reviews_text_placeholder()}
        maxlength={REVIEW_TEXT_MAX_LENGTH}
        value={formText}
        oninput={(e) => setText(e.currentTarget.value)}></textarea>
      <div class="mt-2 flex items-center justify-between gap-3">
        {#if appConfig.socialEnabled}
          <label class="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={formSpoiler} onChange={setSpoiler} />
            {m.reviews_spoiler_toggle()}
          </label>
        {/if}
        <p class="timecode ml-auto text-right text-[0.7rem]">
          {#if initial.restored}
            <span class="text-accent">{m.reviews_draft_restored()}</span> ·
          {/if}
          <span class:text-accent={formText.length > NEAR_LIMIT}>
            {formText.length} / {REVIEW_TEXT_MAX_LENGTH}
          </span>
        </p>
      </div>
    </div>

    {#if appConfig.socialEnabled}
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span
          class="timecode text-micro v2:text-sm v2:tracking-normal v2:normal-case tracking-[0.18em] uppercase">
          {m.common_visible_to()}
        </span>
        <SegmentedControl
          label={m.common_visible_to()}
          options={[
            { value: "FRIENDS", label: m.common_friends(), icon: "users" },
            { value: "PUBLIC", label: m.common_public(), icon: "globe" },
          ]}
          value={formVisibility}
          onChange={(v) => (formVisibility = v)} />
      </div>
    {/if}

    {#if review && revisions.length > 1}
      <div>
        <button
          type="button"
          class="btn border-border text-dim hover:text-fg hover:bg-surface-2 w-full border border-dashed"
          aria-expanded={showRevisions}
          aria-controls="review-revisions"
          onclick={() => (showRevisions = !showRevisions)}>
          {m.reviews_revisions_link({ count: revisions.length })}
          <Icon
            name="chevron-down"
            class="h-4 w-4 transition-transform duration-200 motion-reduce:transition-none {showRevisions
              ? 'rotate-180'
              : ''}" />
        </button>
        {#if showRevisions}
          <div
            id="review-revisions"
            class="pt-2"
            transition:slide={{ duration: reduced ? 0 : 200 }}>
            <ul
              class="border-border divide-border max-h-64 divide-y overflow-y-auto rounded-xl border">
              {#each revisions as rev, i (i)}
                <li class="flex flex-col gap-1 px-3 py-2.5">
                  <div class="flex items-center gap-2 text-xs">
                    <span class="timecode text-fg font-semibold">
                      V{revisions.length - i}
                    </span>
                    <span class="timecode text-accent">
                      {formatRating(rev.rating)}/10
                    </span>
                    <span class="text-dim ml-auto">
                      {formatDate(rev.createdAt, DATE_MEDIUM_OPTIONS)}
                    </span>
                  </div>
                  {#if rev.text}
                    <p class="text-dim text-sm italic">« {rev.text} »</p>
                  {:else}
                    <p class="text-dim text-sm italic opacity-60">
                      {m.reviews_no_text()}
                    </p>
                  {/if}
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    {/if}

    {#if error}
      <p class="text-danger text-sm">{error}</p>
    {/if}
  </div>

  {#snippet actions()}
    <div class="flex items-center gap-2">
      {#if review}
        <button class="btn btn-danger" disabled={busy} onclick={doDelete}>
          {m.common_delete()}
        </button>
      {/if}
      <span class="flex-1"></span>
      <button class="btn btn-ghost" disabled={busy} onclick={cancel}>
        {m.common_cancel()}
      </button>
      <button
        class="btn btn-primary"
        disabled={busy || formRating === null}
        onclick={save}>
        {isUiV2() ? m.reviews_publish() : m.common_save()}
      </button>
    </div>
  {/snippet}
</Modal>
