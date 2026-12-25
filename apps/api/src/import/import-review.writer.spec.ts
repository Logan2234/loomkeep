import { ErrorCode } from "@loomkeep/shared/catalog";
import { REVIEW_TEXT_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { WorkTargetType } from "@loomkeep/shared/enums";
import { HttpStatus } from "@nestjs/common";
import { vi } from "vitest";
import { AppException } from "../common/app.exception";
import { RatingService } from "../reviews/rating.service";
import { ImportReviewWriter } from "./import-review.writer";

function setup(existing: { id: string } | null = null) {
  const reviews = {
    upsert: vi.fn().mockResolvedValue(undefined),
    setRating: vi.fn().mockResolvedValue(undefined),
  };
  const writer = new ImportReviewWriter(
    { review: { findUnique: vi.fn().mockResolvedValue(existing) } } as never,
    reviews as never,
    reviews as unknown as RatingService,
  );
  return { writer, reviews };
}

describe("ImportReviewWriter", () => {
  it("writes a rating alone, or with its review cut to the limit", async () => {
    const { writer, reviews } = setup();

    await writer.write("u1", WorkTargetType.GAME, "g1", 8);
    await writer.write(
      "u1",
      WorkTargetType.GAME,
      "g2",
      6,
      "x".repeat(REVIEW_TEXT_MAX_LENGTH + 1),
    );

    expect(reviews.setRating).toHaveBeenCalledExactlyOnceWith(
      "u1",
      "GAME",
      "g1",
      8,
      { imported: true },
    );
    expect(reviews.upsert).toHaveBeenCalledExactlyOnceWith(
      "u1",
      "GAME",
      "g2",
      { rating: 6, text: "x".repeat(REVIEW_TEXT_MAX_LENGTH) },
      { imported: true },
    );
  });

  it("drops a review without a rating, and leaves the user's own rating", async () => {
    const fresh = setup();
    await fresh.writer.write("u1", WorkTargetType.BOOK, "b1", null, "Great");
    const rated = setup({ id: "r1" });
    await rated.writer.write("u1", WorkTargetType.BOOK, "b1", 8, "Great");

    for (const { reviews } of [fresh, rated]) {
      expect(reviews.upsert).not.toHaveBeenCalled();
      expect(reviews.setRating).not.toHaveBeenCalled();
    }
  });

  it("skips a work not out yet, and lets any other failure through", async () => {
    const { writer, reviews } = setup();
    reviews.setRating.mockRejectedValueOnce(
      new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryGameNotReleased,
      ),
    );
    await writer.write("u1", WorkTargetType.GAME, "g1", 8);

    reviews.setRating.mockRejectedValueOnce(new Error("locked"));
    await expect(
      writer.write("u1", WorkTargetType.GAME, "g1", 8),
    ).rejects.toThrow("locked");
  });
});
