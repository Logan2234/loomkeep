import { existsSync } from "node:fs";
import { join } from "node:path";
import { prismaWrites, schemaModels } from "./test-utils/prisma-writes";

// A table is written by the module that owns it: the folder of src/ named
// like the prisma/schema/<module>.prisma file that declares it. Another
// module that needs to change it calls the owner (a writer such as
// users/user-url-token.writer.ts, a service) or publishes an event the
// owner listens to (docs/adr/0004-api-structure.md). Reads are free.

/** Tables two modules genuinely share, beyond their owner. */
const CO_OWNERS: Record<string, string[]> = {
  // auth writes the credentials and second factors, account the deletion
  // and inactivity schedule, both columns of User.
  user: ["auth", "account"],
};

describe("table ownership", () => {
  const models = schemaModels();
  const writes = prismaWrites();

  const crosses = ({ file, model }: { file: string; model: string }) => {
    const module = file.split("/")[0];
    return module !== models.get(model) && !CO_OWNERS[model]?.includes(module);
  };

  it("names each schema file after the module that owns its tables", () => {
    const owners = new Set(models.values());
    expect(
      [...owners].filter((owner) => !existsSync(join(__dirname, owner))),
    ).toEqual([]);
  });

  it("writes a table only from the module that owns it", () => {
    const offenders = writes
      .filter(crosses)
      .map(
        ({ file, line, model, op }) =>
          `${file}:${line} ${model}.${op} (owned by ${models.get(model)})`,
      );

    expect(offenders).toEqual([]);
  });
});
