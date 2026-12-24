import { MAX_SESSION_DURATION_MINUTES } from "../contracts/session";

export function timerMinutes(elapsedSeconds: number): number {
  return Math.min(
    MAX_SESSION_DURATION_MINUTES,
    Math.max(1, Math.ceil(elapsedSeconds / 60)),
  );
}
