import { Prisma } from "@prisma/client";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * What deleting an account does to each relation to `User` in the schema.
 * Owned rows cascade away; the few kept are detached (SetNull) and listed
 * here with why they outlive the account. A new relation fails until it says
 * which, and a default `onDelete` (Restrict on a required relation) would
 * make every deletion fail (audit 2026-11-17, TST-03).
 */
const DETACHED: Record<string, string> = {
  "Comment.author": "a public contribution, shown by « Deleted user »",
  "ImportRun.user":
    "import figures, their details forgotten (forgetImportRunDetails)",
  "Invitation.createdBy": "an invitation sent by an administrator",
  "ListItem.addedBy": "a title in someone else's list",
  "Message.author": "erased before the delete (ChatService.eraseAuthor)",
  "ModerationDecision.decidedBy": "a moderator's decision about others",
  "ModerationDecision.subject":
    "the record of a decision, kept for the DSA (Article 17)",
  "Report.reporter": "a report others handled",
  "Report.resolvedBy": "reports handled as a moderator, about others",
  "Report.targetOwner": "a report about the account, kept for moderation",
  "Review.user":
    "a public contribution, shown by « Deleted user »; its earlier versions are dropped (forgetReviewRevisions)",
  "SecurityEvent.user":
    "the security log, IP and details forgotten (USER_DELETED stays)",
};

/**
 * Each relation to `User` and its `onDelete`, read from the schema files:
 * Prisma 7's runtime DMMF no longer carries it. A list (`Invitation.redeemedBy`)
 * holds no key, the accounts point at it: it is kept apart.
 */
function userRelations() {
  const dir = resolve(__dirname, "../../prisma/schema");
  const relations = new Map<string, string | null>();
  const lists = new Set<string>();

  for (const file of readdirSync(dir).filter((f) => f.endsWith(".prisma"))) {
    const schema = readFileSync(resolve(dir, file), "utf8");

    for (const [, model, body] of schema.matchAll(
      /^model (\w+) \{([\s\S]*?)^\}/gm,
    )) {
      for (const [, field, list, attributes] of body.matchAll(
        /^\s+(\w+)\s+User(\[\])?\??\s+(@relation\(.*)$/gm,
      )) {
        if (list) {
          lists.add(`${model}.${field}`);
          continue;
        }

        relations.set(
          `${model}.${field}`,
          /onDelete: (\w+)/.exec(attributes)?.[1] ?? null,
        );
      }
    }
  }

  return { relations, lists };
}

describe("account deletion coverage", () => {
  const { relations, lists } = userRelations();

  it("reads every relation to User Prisma knows of", () => {
    const known = Prisma.dmmf.datamodel.models.flatMap((model) =>
      model.fields
        .filter((field) => field.type === "User")
        .map((field) => `${model.name}.${field.name}`),
    );

    expect([...relations.keys(), ...lists].sort()).toEqual(known.sort());
  });

  it("cascades every relation to User, or detaches one listed with its reason", () => {
    const unclassified = [...relations]
      .filter(([key, onDelete]) =>
        key in DETACHED ? onDelete !== "SetNull" : onDelete !== "Cascade",
      )
      .map(([key, onDelete]) => `${key}: onDelete ${onDelete ?? "(default)"}`);

    expect(unclassified).toEqual([]);
  });

  it("lists only relations that still exist", () => {
    expect(Object.keys(DETACHED).filter((key) => !relations.has(key))).toEqual(
      [],
    );
  });
});
