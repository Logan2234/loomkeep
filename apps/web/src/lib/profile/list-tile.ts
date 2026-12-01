import type { MyListDto } from "#lib/api/generated/contracts.js";

export type ListTile =
  | { kind: "create"; key: "create" }
  | { kind: "list"; key: string; list: MyListDto };
