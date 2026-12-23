import {
  RATING_MAX,
  RATING_MIN,
  RATING_STEP,
} from "@loomkeep/shared/contracts";
import { applyDecorators } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import {
  IsNumber,
  Max,
  Min,
  registerDecorator,
  ValidationOptions,
} from "class-validator";

// class-validator's @IsDivisibleBy truncates its divisor to an integer, so
// it can't express 0.5.
/** A rating on the half-point grid (7, 7.5 — not 7.3). */
export function IsRatingStep(options?: ValidationOptions) {
  return function (target: object, propertyKey: string | symbol): void {
    registerDecorator({
      name: "isRatingStep",
      target: target.constructor,
      propertyName: propertyKey as string,
      options,
      validator: {
        validate(value: unknown): boolean {
          return (
            typeof value === "number" && Number.isInteger(value / RATING_STEP)
          );
        },
        defaultMessage(): string {
          return `rating must be a multiple of ${RATING_STEP}`;
        },
      },
    });
  };
}

/**
 * A rating as every entry and review takes it: 0 to 10, in half points. The
 * Swagger plugin only reads `@Min`/`@Max` written on the property itself, so
 * the bounds are given to OpenAPI here.
 */
export const IsRating = () =>
  applyDecorators(
    ApiProperty({ minimum: RATING_MIN, maximum: RATING_MAX }),
    IsNumber(),
    Min(RATING_MIN),
    Max(RATING_MAX),
    IsRatingStep(),
  );

/**
 * Snaps a rating onto the half-point grid within the scale, as the database's
 * CHECK on Review.rating requires. For the paths no DTO validates — an
 * import's parsed score (Storygraph's quarter stars, a provider's 7.3).
 */
export function toRatingStep(rating: number): number {
  const clamped = Math.min(RATING_MAX, Math.max(RATING_MIN, rating));
  return Math.round(clamped / RATING_STEP) * RATING_STEP;
}
