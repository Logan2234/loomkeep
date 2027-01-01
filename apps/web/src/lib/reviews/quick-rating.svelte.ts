import { deleteReview, upsertReview } from "#lib/api/client.js";
import type { ReviewDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import {
  holdDeletion,
  releaseDeletion,
  takeBackDeletion,
} from "#lib/reviews/held-deletions.js";
import { createMyReview } from "#lib/reviews/my-review.svelte.js";
import { deferUndoable } from "#lib/ui/deferred-action.js";
import type { WorkTargetType } from "@loomkeep/shared/enums";
import { useQueryClient } from "@tanstack/svelte-query";

type RatingTarget = { targetType: WorkTargetType; targetId: string };

const SAVE_DELAY_MS = 500;

/**
 * A rating given in place, without the review window: saved as soon as it is
 * picked, the review's text and audience kept. The arrow keys walk through
 * many ratings: only the one they stop on is sent. Clearing it deletes the
 * review, so one with a text goes behind an undo toast.
 */
export function createQuickRating(
  target: () => RatingTarget,
  onSaved?: () => void,
) {
  const queryClient = useQueryClient();
  const mine = createMyReview(target);
  let picked = $state<{ rating: number | null; of: string } | null>(null);
  let timer: { id: ReturnType<typeof setTimeout>; of: string } | undefined;

  type Saved = {
    /** What was rated: the page may show another work by the time it is sent. */
    to: RatingTarget;
    rating: number | null;
    /** The review as it was. */
    before: ReviewDto | null;
  };

  function show(to: RatingTarget, review: ReviewDto | null) {
    queryClient.setQueryData(
      keys.reviews.mine(to.targetType, to.targetId),
      review,
    );
  }

  const saveMut = createApiMutation(() => {
    const { targetType, targetId } = target();
    return {
      mutate: async ({
        to,
        rating,
        before,
      }: Saved): Promise<ReviewDto | null> => {
        if (rating === null) {
          await deleteReview(to.targetType, to.targetId);
          return null;
        }

        return upsertReview(to.targetType, to.targetId, {
          rating,
          text: before?.text ?? null,
          visibility:
            before?.visibility ??
            auth.user?.defaultReviewVisibility ??
            "FRIENDS",
          spoilerTag: before?.spoilerTag ?? false,
        });
      },
      invalidates: invalidate.all(
        invalidate.myReviews(),
        invalidate.library(),
        invalidate.reviewSummary(targetType, targetId),
      ),
      onSuccess: (saved, { to }) => {
        show(to, saved);
        if (picked?.of === to.targetId) picked = null;
        onSaved?.();
      },
      onError: (_err: unknown, { to, rating, before }) => {
        if (picked?.of === to.targetId) picked = null;
        // Already off screen when its deletion was held.
        if (rating === null) show(to, before);
      },
      errorToast: true,
    };
  });

  function removeWritten(to: RatingTarget, before: ReviewDto) {
    const restore = () => {
      releaseDeletion(to.targetType, to.targetId);
      show(to, before);
    };

    const undoable = deferUndoable({
      message: m.reviews_deleted_toast(),
      hide: () => show(to, null),
      restore,
      commit: () => {
        releaseDeletion(to.targetType, to.targetId);
        saveMut.mutate({ to, rating: null, before });
      },
    });
    holdDeletion(to.targetType, to.targetId, () => {
      undoable.cancel();
      restore();
      return before;
    });
  }

  return {
    get rating(): number | null {
      return picked?.of === target().targetId
        ? picked.rating
        : (mine.review?.rating ?? null);
    },
    get review(): ReviewDto | null {
      return mine.review;
    },
    get loaded(): boolean {
      return mine.loaded;
    },
    rate(rating: number | null) {
      const to = target();
      // The rating of the work shown before still has to go out.
      if (timer?.of === to.targetId) clearTimeout(timer.id);
      const before =
        takeBackDeletion(to.targetType, to.targetId) ?? mine.review;

      if (rating === null && before?.text) {
        picked = null;
        removeWritten(to, before);
        return;
      }

      picked = { rating, of: to.targetId };

      if (rating === (before?.rating ?? null)) {
        picked = null;
        return;
      }

      timer = {
        id: setTimeout(
          () => saveMut.mutate({ to, rating, before }),
          SAVE_DELAY_MS,
        ),
        of: to.targetId,
      };
    },
    set: mine.set,
    refresh: mine.refresh,
  };
}
