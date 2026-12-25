import { vi } from "vitest";
import { RatingService } from "./rating.service";
import { ReviewPublisherService } from "./review-publisher.service";
import { ReviewService } from "./review.service";

describe("unreleased movie reviews", () => {
  const make = () => {
    const upsert = vi.fn();
    const deleteMany = vi.fn();
    const prisma = {
      mediaItem: {
        count: vi.fn().mockResolvedValue(1),
        findUnique: vi.fn().mockResolvedValue({
          type: "MOVIE",
          status: "Post Production",
          movieReleaseDates: [{ country: "US", date: "2099-12-18", type: 3 }],
        }),
      },
      review: {
        upsert,
        findUnique: vi.fn().mockResolvedValue(null),
        deleteMany,
      },
    };
    const publisher = new ReviewPublisherService(
      prisma as never,
      {} as never,
      {} as never,
    );
    const service = new ReviewService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      publisher,
    );
    const ratings = new RatingService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      publisher,
    );
    return { service, ratings, upsert, deleteMany };
  };

  it("rejects a direct review before creating a review or activity", async () => {
    const { service, upsert } = make();
    await expect(
      service.upsert("u1", "MEDIA", "m1", { rating: 8, text: "My review" }),
    ).rejects.toMatchObject({ code: "library.movie_not_released" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("also rejects the quick-rating path", async () => {
    const { ratings, upsert } = make();
    await expect(
      ratings.setRating("u1", "MEDIA", "m1", 8),
    ).rejects.toMatchObject({ code: "library.movie_not_released" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("still allows removing an old rating", async () => {
    const { ratings, deleteMany } = make();
    await ratings.setRating("u1", "MEDIA", "m1", null);
    expect(deleteMany).toHaveBeenCalled();
  });
});
