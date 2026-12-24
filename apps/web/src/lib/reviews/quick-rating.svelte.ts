import { deleteReview, upsertReview } from "#lib/api/client.js";
import type { ReviewDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { createMyReview } from "#lib/reviews/my-review.svelte.js";
import { formatRating } from "#lib/ui/format.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import type { WorkTargetType } from "@loomkeep/shared/enums";
import { useQueryClient } from "@tanstack/svelte-query";

type RatingTarget = { targetType: WorkTargetType; targetId: string };

const SAVE_DELAY_MS = 500;
const UNDO_MS = 5000;

/**
 * A rating given in place, without the review window: saved as soon as it is
 * picked, the review's text and audience kept, with an undo. The arrow keys
 * walk through many ratings: only the one they stop on is sent.
 */
export function createQuickRating(
  target: () => RatingTarget,
  onSaved?: () => void,
) {
  const queryClient = useQueryClient();
  const mine = createMyReview(target);
  let picked = $state<{ rating: number | null; of: string } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  type Saved = {
    /** What was rated: the page may show another work by the time it is sent. */
    to: RatingTarget;
    rating: number | null;
    /** The review as it was, for the undo. */
    before: ReviewDto | null;
    undoing?: boolean;
  };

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
      onSuccess: (saved, { to, before, undoing }) => {
        queryClient.setQueryData(
          keys.reviews.mine(to.targetType, to.targetId),
          saved,
        );
        picked = null;
        onSaved?.();
        if (undoing) return;
        toast.action(
          saved
            ? m.reviews_rating_saved({ rating: formatRating(saved.rating) })
            : m.reviews_rating_removed(),
          {
            label: m.common_undo(),
            onSelect: () =>
              saveMut.mutate({
                to,
                rating: before?.rating ?? null,
                before,
                undoing: true,
              }),
          },
          "info",
          UNDO_MS,
        );
      },
      onError: () => (picked = null),
      errorToast: true,
    };
  });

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
      clearTimeout(timer);
      const before = mine.review;
      const to = target();
      picked = { rating, of: to.targetId };

      if (rating === (before?.rating ?? null)) {
        picked = null;
        return;
      }

      timer = setTimeout(
        () => saveMut.mutate({ to, rating, before }),
        SAVE_DELAY_MS,
      );
    },
    set: mine.set,
    refresh: mine.refresh,
  };
}
