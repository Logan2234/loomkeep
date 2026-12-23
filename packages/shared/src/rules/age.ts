const ADULT_AGE = 18;

/**
 * Full years between two dates, read in UTC on both sides: a birth date has
 * no time zone, and the web and the API must agree on the day it falls.
 */
export function ageInYears(birthDate: Date, now: Date): number {
  const hadBirthdayThisYear =
    now.getUTCMonth() > birthDate.getUTCMonth() ||
    (now.getUTCMonth() === birthDate.getUTCMonth() &&
      now.getUTCDate() >= birthDate.getUTCDate());
  const years = now.getUTCFullYear() - birthDate.getUTCFullYear();
  return hadBirthdayThisYear ? years : years - 1;
}

/** Whether someone born on `birthDate` (a date or `YYYY-MM-DD`) has turned 18; unknown is never adult. */
export function isAdult(
  birthDate: Date | string | null,
  now = new Date(),
): boolean {
  return !!birthDate && ageInYears(new Date(birthDate), now) >= ADULT_AGE;
}
