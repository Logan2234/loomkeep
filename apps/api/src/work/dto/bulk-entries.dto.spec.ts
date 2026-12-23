import { ValidationPipe } from "@nestjs/common";
import { expect, it } from "vitest";
import { BulkEntriesTargetBody } from "./bulk-entries.dto";

// The API drops the fields a body doesn't declare: a filter missing here
// widened a bulk removal to the whole library.
it("keeps the loan filter of a filter-wide target", async () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });

  await expect(
    pipe.transform(
      { filters: { loan: "LENT" } },
      { type: "body", metatype: BulkEntriesTargetBody },
    ),
  ).resolves.toEqual({ filters: { loan: "LENT" } });
});
