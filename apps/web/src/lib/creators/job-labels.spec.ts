import { m } from "#lib/paraglide/messages.js";
import { expect, it } from "vitest";
import { jobsLabel } from "./job-labels";

it("says each trade once, in the reader's language", () => {
  expect(jobsLabel(["Screenplay", "Teleplay", "Producer"])).toBe(
    `${m.creator_job_screenplay()}, ${m.creator_job_producer()}`,
  );
});

it("keeps a rare job as TMDB names it", () => {
  expect(jobsLabel(["Transportation Captain"])).toBe("Transportation Captain");
});
